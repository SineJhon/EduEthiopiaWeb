import "server-only";
import { createHash } from "node:crypto";

const mimeByExtension: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

function safeFileName(input: string) {
  const base = input.split(/[\\/]/).pop()?.normalize("NFKC") ?? "";
  const sanitized = base.replace(/[^A-Za-z0-9._-]/g, "_").replace(/^\.+/, "").slice(0, 180);
  if (!sanitized || !sanitized.includes(".")) throw new Error("Choose a valid file name.");
  return sanitized;
}

export async function inspectUpload(file: File, maxBytes: number, includeDocuments = false) {
  if (!(file instanceof File) || file.size < 1 || file.size > maxBytes) {
    throw new Error(`The file must be between 1 byte and ${Math.floor(maxBytes / 1024 / 1024)} MB.`);
  }
  const fileName = safeFileName(file.name);
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  const mimeType = mimeByExtension[extension];
  const permitted = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
  if (includeDocuments) permitted.push(
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  );
  if (!mimeType || !permitted.includes(mimeType) || file.type !== mimeType) {
    throw new Error("This file type is not supported.");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const valid = mimeType === "application/pdf"
    ? new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-"
    : mimeType === "image/png"
      ? bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b)
      : mimeType === "image/jpeg"
        ? bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
        : mimeType === "image/webp"
          ? bytes.length >= 12 && new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" && new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP"
          : bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  if (!valid) throw new Error("The uploaded file does not match its declared format.");

  return {
    bytes,
    fileName,
    mimeType,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    size: file.size,
  };
}

export function uploadExtension(fileName: string) {
  return fileName.split(".").pop()?.toLowerCase() ?? "bin";
}
