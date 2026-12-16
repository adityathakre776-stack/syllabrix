"use client";

import mammoth from "mammoth";

export interface ExtractedDocumentResult {
  text: string;
  method: "pdfjs" | "tesseract_ocr" | "mammoth_docx" | "plain_text";
  pageCount: number;
  ocrUsed: boolean;
}

export async function extractDocumentContent(
  file: File,
  onProgress?: (status: string, pct: number) => void
): Promise<ExtractedDocumentResult> {
  const mime = file.type.toLowerCase();
  const ext = file.name.split(".").pop()?.toLowerCase() || "";

  // 1. Plain text / markdown
  if (mime.startsWith("text/") || ext === "txt" || ext === "md") {
    onProgress?.("Reading text document...", 50);
    const text = await file.text();
    onProgress?.("Text extraction complete", 100);
    return { text: text.trim(), method: "plain_text", pageCount: 1, ocrUsed: false };
  }

  // 2. DOCX via Mammoth
  if (
    mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    ext === "docx"
  ) {
    onProgress?.("Extracting text from DOCX document...", 40);
    const arrayBuffer = await file.arrayBuffer();
    const res = await mammoth.extractRawText({ arrayBuffer });
    onProgress?.("DOCX extraction complete", 100);
    return {
      text: (res.value || "").trim(),
      method: "mammoth_docx",
      pageCount: 1,
      ocrUsed: false,
    };
  }

  // 3. Images / Screenshots via Tesseract OCR
  if (mime.startsWith("image/") || ["png", "jpg", "jpeg", "webp"].includes(ext)) {
    onProgress?.("Initializing Tesseract OCR engine...", 15);
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("eng", 1, {
      logger: (m) => {
        if (m.status === "recognizing text" && typeof m.progress === "number") {
          onProgress?.("Running OCR on image...", Math.round(20 + m.progress * 75));
        }
      },
    });
    try {
      const { data } = await worker.recognize(file);
      onProgress?.("OCR complete", 100);
      return {
        text: (data.text || "").trim(),
        method: "tesseract_ocr",
        pageCount: 1,
        ocrUsed: true,
      };
    } finally {
      await worker.terminate();
    }
  }

  // 4. PDF (Digital text via PDF.js, with automatic Tesseract OCR fallback per scanned page)
  if (mime === "application/pdf" || ext === "pdf") {
    onProgress?.("Loading PDF via PDF.js...", 10);
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
    const totalPages = pdf.numPages;

    const pageTexts: string[] = [];
    let ocrUsed = false;
    let ocrWorker: Awaited<ReturnType<typeof import("tesseract.js").createWorker>> | null =
      null;

    try {
      for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
        onProgress?.(
          `Extracting page ${pageNum} of ${totalPages}...`,
          Math.round(10 + (pageNum / totalPages) * 80)
        );
        const page = await pdf.getPage(pageNum);
        const textContent = await page.getTextContent();
        const rawPageText = textContent.items
          .map((item) => ("str" in item ? item.str : ""))
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();

        if (rawPageText.length >= 40) {
          pageTexts.push(`--- Page ${pageNum} ---\n${rawPageText}`);
        } else {
          // Scanned PDF page: render to offscreen canvas and OCR via Tesseract
          ocrUsed = true;
          onProgress?.(
            `Running OCR on scanned page ${pageNum} of ${totalPages}...`,
            Math.round(15 + (pageNum / totalPages) * 80)
          );
          const viewport = page.getViewport({ scale: 1.8 });
          const canvas = document.createElement("canvas");
          const ctx = canvas.getContext("2d");
          if (ctx) {
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            await page.render({ canvasContext: ctx, viewport, canvas }).promise;
            if (!ocrWorker) {
              const { createWorker } = await import("tesseract.js");
              ocrWorker = await createWorker("eng");
            }
            const { data } = await ocrWorker.recognize(canvas);
            const ocrText = (data.text || "").trim();
            pageTexts.push(`--- Page ${pageNum} (OCR) ---\n${ocrText || rawPageText}`);
          } else {
            pageTexts.push(`--- Page ${pageNum} ---\n${rawPageText}`);
          }
        }
      }
    } finally {
      if (ocrWorker) {
        await ocrWorker.terminate();
      }
    }

    onProgress?.("Document extraction finished", 100);
    return {
      text: pageTexts.join("\n\n").trim(),
      method: ocrUsed ? "tesseract_ocr" : "pdfjs",
      pageCount: totalPages,
      ocrUsed,
    };
  }

  throw new Error(
    `Unsupported file format (${file.name}). Please upload PDF, PNG, JPG, WEBP, DOCX, or TXT.`
  );
}
