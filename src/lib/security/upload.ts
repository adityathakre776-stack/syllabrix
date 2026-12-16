import "server-only";

export const ALLOWED_UPLOAD_MIME_TYPES: Record<string, string[]> = {
  document: [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
  ],
  image: ["image/png", "image/jpeg", "image/webp", "image/gif"],
  material: [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "image/png",
    "image/jpeg",
    "image/webp",
    "text/plain",
  ],
  submission: [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "image/png",
    "image/jpeg",
    "image/webp",
    "text/plain",
  ],
};

export function sanitizeFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() || "upload";
  return base
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_{2,}/g, "_")
    .slice(0, 120);
}

export function validateFileUpload(
  file: File,
  kind: keyof typeof ALLOWED_UPLOAD_MIME_TYPES,
  maxBytes = 20 * 1024 * 1024
): { ok: true } | { ok: false; error: string } {
  if (!file || file.size <= 0) {
    return { ok: false, error: "File is empty." };
  }
  if (file.size > maxBytes) {
    return {
      ok: false,
      error: `File exceeds maximum size of ${Math.round(maxBytes / (1024 * 1024))} MB.`,
    };
  }
  const allowed = ALLOWED_UPLOAD_MIME_TYPES[kind];
  if (!allowed.includes(file.type)) {
    return {
      ok: false,
      error: `Unsupported file type (${file.type || "unknown"}).`,
    };
  }
  return { ok: true };
}
