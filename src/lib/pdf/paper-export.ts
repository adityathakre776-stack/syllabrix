import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export interface ExportPaperQuestion {
  sectionTitle?: string;
  questionText: string;
  questionType: string;
  marks: number;
  options?: Array<{ optionLabel: string; optionText: string; isCorrect?: boolean }>;
  correctAnswer?: string | null;
  explanation?: string | null;
}

export interface ExportPaperOptions {
  institutionName: string;
  title: string;
  courseName: string;
  subjectName: string;
  paperCode?: string;
  setLabel?: string;
  examDate?: string;
  durationMinutes: number;
  totalMarks: number;
  instructions?: string;
  includeAnswerKey?: boolean;
  questions: ExportPaperQuestion[];
}

export function exportQuestionPaperPdf(paper: ExportPaperOptions) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 54) {
      doc.addPage();
      y = 48;
    }
  };

  // Header Banner
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(paper.institutionName.toUpperCase(), pageWidth / 2, y, { align: "center" });
  y += 20;

  doc.setFontSize(13);
  doc.setTextColor(30, 58, 138);
  doc.text(paper.title, pageWidth / 2, y, { align: "center" });
  y += 18;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  const metaLine = [
    `Course: ${paper.courseName}`,
    `Subject: ${paper.subjectName}`,
    paper.paperCode ? `Code: ${paper.paperCode}` : null,
    paper.setLabel ? `Set: ${paper.setLabel}` : null,
  ]
    .filter(Boolean)
    .join("   |   ");
  doc.text(metaLine, pageWidth / 2, y, { align: "center" });
  y += 16;

  const timingLine = [
    `Date: ${paper.examDate || "____ / ____ / 20____"}`,
    `Duration: ${paper.durationMinutes} Minutes`,
    `Maximum Marks: ${paper.totalMarks}`,
  ].join("     |     ");
  doc.text(timingLine, pageWidth / 2, y, { align: "center" });
  y += 16;

  // Student Name & Roll Number Box
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, maxWidth, 34, 4, 4, "FD");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text("Student Name: ___________________________________", margin + 12, y + 21);
  doc.text("Roll / ID No.: ____________________", pageWidth - margin - 185, y + 21);
  y += 48;

  // General Instructions
  if (paper.instructions) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text("General Instructions:", margin, y);
    y += 14;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    const instrLines = doc.splitTextToSize(paper.instructions, maxWidth);
    doc.text(instrLines, margin, y);
    y += instrLines.length * 13 + 10;
  }

  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  // Questions
  let currentSection = "";
  paper.questions.forEach((q, idx) => {
    const section = q.sectionTitle || "Section A";
    if (section !== currentSection) {
      currentSection = section;
      ensureSpace(32);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(30, 58, 138);
      doc.text(section, margin, y);
      y += 16;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    const qPrefix = `Q${idx + 1}. `;
    const marksBadge = `[${q.marks} ${q.marks === 1 ? "Mark" : "Marks"}]`;
    const qLines = doc.splitTextToSize(`${qPrefix}${q.questionText}`, maxWidth - 65);
    ensureSpace(qLines.length * 14 + (q.options?.length ?? 0) * 16 + 18);

    doc.text(qLines, margin, y);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(91, 33, 182);
    doc.text(marksBadge, pageWidth - margin, y, { align: "right" });
    y += qLines.length * 14 + 4;

    if (q.options && q.options.length > 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      for (const opt of q.options) {
        const optLines = doc.splitTextToSize(
          `(${opt.optionLabel}) ${opt.optionText}`,
          maxWidth - 24
        );
        ensureSpace(optLines.length * 13 + 4);
        doc.text(optLines, margin + 18, y);
        y += optLines.length * 13 + 2;
      }
    }
    y += 10;
  });

  if (paper.includeAnswerKey) {
    doc.addPage();
    y = 48;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(`${paper.title} — Answer Key`, margin, y);
    y += 18;

    autoTable(doc, {
      startY: y,
      head: [["Q#", "Type", "Marks", "Answer", "Explanation"]],
      body: paper.questions.map((q, idx) => {
        const correctOpts = q.options
          ?.filter((o) => o.isCorrect)
          .map((o) => `${o.optionLabel}: ${o.optionText}`)
          .join(", ");
        return [
          `Q${idx + 1}`,
          q.questionType.toUpperCase(),
          String(q.marks),
          correctOpts || q.correctAnswer || "Descriptive / Rubric",
          q.explanation || "—",
        ];
      }),
      styles: { fontSize: 8.5, cellPadding: 6 },
      headStyles: { fillColor: [30, 58, 138] },
    });
  }

  // Page numbers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `SYLLABRIX • ${paper.title}   |   Page ${i} of ${totalPages}`,
      pageWidth / 2,
      pageHeight - 24,
      { align: "center" }
    );
  }

  const safeName = paper.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  doc.save(`${safeName || "question-paper"}.pdf`);
}

export function exportReportTablePdf(params: {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  fileName: string;
}) {
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(params.title, 40, 44);

  if (params.subtitle) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(params.subtitle, 40, 62);
  }

  autoTable(doc, {
    startY: params.subtitle ? 78 : 62,
    head: [params.headers],
    body: params.rows.map((r) => r.map(String)),
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [30, 58, 138] },
  });

  const totalPages = doc.getNumberOfPages();
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Generated by SYLLABRIX   |   Page ${i} of ${totalPages}`,
      pageWidth / 2,
      pageHeight - 20,
      { align: "center" }
    );
  }

  doc.save(`${params.fileName}.pdf`);
}
