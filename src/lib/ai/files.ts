import { extractText, getDocumentProxy } from "unpdf";
import mammoth from "mammoth";

const ZIP_CODE_EXT_RE =
  /\.(ts|tsx|js|jsx|py|json|md|txt|css|html|java|c|cpp|go|rs|rb|php|sh|yml|yaml|xml|csv)$/i;
const ZIP_SKIP_PATH_RE = /(?:^|\/)(?:node_modules|\.git|\.next|dist|build|coverage)\//i;

/** Read text-like entries from a ZIP using Central Directory offsets (supports data descriptors & stored/deflate). */
export async function extractZipTextBundle(bytes: Uint8Array): Promise<{ bundle: string; files: string[] }> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const entries: Array<{
    name: string;
    method: number;
    compressedSize: number;
    dataStart: number;
  }> = [];

  // Locate End of Central Directory (0x06054b50) scanning backwards from the end.
  let eocdOffset = -1;
  const minScan = Math.max(0, bytes.length - 65_557);
  for (let i = bytes.length - 22; i >= minScan; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset >= 0) {
    const cdCount = view.getUint16(eocdOffset + 10, true);
    let cdOffset = view.getUint32(eocdOffset + 16, true);
    for (let i = 0; i < cdCount && cdOffset + 46 <= bytes.length; i++) {
      if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
      const method = view.getUint16(cdOffset + 10, true);
      const compressedSize = view.getUint32(cdOffset + 20, true);
      const nameLength = view.getUint16(cdOffset + 28, true);
      const extraLength = view.getUint16(cdOffset + 30, true);
      const commentLength = view.getUint16(cdOffset + 32, true);
      const localHeaderOffset = view.getUint32(cdOffset + 42, true);
      const name = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLength));
      cdOffset += 46 + nameLength + extraLength + commentLength;
      if (localHeaderOffset + 30 > bytes.length || view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
        continue;
      }
      const localNameLen = view.getUint16(localHeaderOffset + 26, true);
      const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      entries.push({ name, method, compressedSize, dataStart });
    }
  } else {
    // Fallback: sequential local file headers
    let offset = 0;
    while (offset + 30 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
      const method = view.getUint16(offset + 8, true);
      const compressedSize = view.getUint32(offset + 18, true);
      const nameLength = view.getUint16(offset + 26, true);
      const extraLength = view.getUint16(offset + 28, true);
      const nameStart = offset + 30;
      const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLength));
      const dataStart = nameStart + nameLength + extraLength;
      entries.push({ name, method, compressedSize, dataStart });
      offset = dataStart + compressedSize;
      if (compressedSize === 0 && method !== 0) break;
    }
  }

  const files: string[] = [];
  const sections: string[] = [];
  for (const entry of entries) {
    const cleanName = entry.name.replace(/\\/g, "/");
    if (!cleanName || cleanName.endsWith("/") || cleanName.includes("..")) continue;
    if (ZIP_SKIP_PATH_RE.test(cleanName)) continue;
    if (!ZIP_CODE_EXT_RE.test(cleanName)) continue;
    if (entry.compressedSize > 200_000 || entry.dataStart + entry.compressedSize > bytes.length) continue;
    const data = bytes.subarray(entry.dataStart, entry.dataStart + entry.compressedSize);
    let text = "";
    try {
      if (entry.method === 0) text = decoder.decode(data);
      else if (entry.method === 8 && typeof DecompressionStream !== "undefined") {
        const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        text = await new Response(stream).text();
      } else continue;
    } catch {
      continue;
    }
    files.push(cleanName);
    sections.push(`---FILE: ${cleanName}---\n${text.slice(0, 120_000)}`);
    if (files.length >= 80) break;
  }
  if (files.length === 0) {
    throw new Error("No readable code/text files were found in that ZIP. Please upload a project ZIP with source files.");
  }
  return { bundle: sections.join("\n\n").slice(0, 240_000), files };
}

/** Vercel's request body limit is ~4.5 MB; base64 adds ~33%, so keep files at 3 MB. */
const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024;
export const MAX_FILE_TEXT_CHARS = 24_000;
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export function assertAttachmentSize(bytes: Uint8Array, limit = MAX_ATTACHMENT_BYTES) {
  if (bytes.byteLength > limit) {
    throw new Error(
      `File is ${(bytes.byteLength / 1024 / 1024).toFixed(1)} MB. Please attach a file under ${Math.round(
        limit / 1024 / 1024
      )} MB.`
    );
  }
}

export function isSupportedImageMime(mimeType: string): boolean {
  return SUPPORTED_IMAGE_TYPES.has(mimeType.toLowerCase());
}

/** Extract readable text from an uploaded PDF or Word document (server-side, no external service). */
export async function extractDocumentText(
  bytes: Uint8Array,
  mimeType: string,
  filename: string
): Promise<string> {
  assertAttachmentSize(bytes);
  const lowerName = filename.toLowerCase();
  const mime = mimeType.toLowerCase();

  let text = "";
  if (mime === "application/pdf" || lowerName.endsWith(".pdf")) {
    const pdf = await getDocumentProxy(bytes);
    const result = await extractText(pdf, { mergePages: true });
    text = Array.isArray(result.text) ? result.text.join("\n\n") : result.text;
  } else if (
    mime ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    lowerName.endsWith(".docx")
  ) {
    const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    text = result.value;
  } else if (mime.startsWith("text/") || /\.(txt|md|csv|json)$/i.test(lowerName)) {
    text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  } else {
    throw new Error(
      "Unsupported file type. Please attach a PDF, Word (.docx), text, Markdown, CSV, JSON, or image file."
    );
  }

  const clean = text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (clean.length < 20) {
    throw new Error(
      "We could not read readable text from that file. It may be a scanned PDF or an empty document."
    );
  }
  return clean.slice(0, MAX_FILE_TEXT_CHARS);
}

/** Build a downloadable file body from rows supplied by the agent. */
export function buildArtifactContent(
  kind: "csv" | "md" | "html",
  title: string,
  rows: string[][],
  bodyText?: string
): string {
  const safeTitle = title.trim() || "NeuralFly file";
  if (kind === "csv") {
    return rows
      .map((row) =>
        row
          .map((cell) => {
            const value = String(cell ?? "");
            return /[",\n]/.test(value)
              ? `"${value.replace(/"/g, '""')}"`
              : value;
          })
          .join(",")
      )
      .join("\r\n");
  }
  if (kind === "md") {
    const table = rows
      .map((row) => `| ${row.map((c) => String(c ?? "").replace(/\|/g, "\\|")).join(" | ")} |`)
      .join("\n");
    return `# ${safeTitle}\n\n${bodyText?.trim() ?? ""}${table ? `\n\n${table}\n` : "\n"}`;
  }
  const escapeHtml = (value: string) =>
    value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const tableHtml = rows.length
    ? `<table>${rows
        .map(
          (row, index) =>
            `<tr>${row
              .map((cell) =>
                index === 0
                  ? `<th>${escapeHtml(String(cell ?? ""))}</th>`
                  : `<td>${escapeHtml(String(cell ?? ""))}</td>`
              )
              .join("")}</tr>`
        )
        .join("")}</table>`
    : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(
    safeTitle
  )}</title><style>body{font-family:system-ui,sans-serif;margin:2rem;color:#111}table{border-collapse:collapse}th,td{border:1px solid #ccc;padding:.5rem 1rem;text-align:left}</style></head><body><h1>${escapeHtml(
    safeTitle
  )}</h1>${bodyText ? `<p>${escapeHtml(bodyText).replace(/\n/g, "<br>")}</p>` : ""}${tableHtml}</body></html>`;
}

export function safeArtifactFilename(filename: string, kind: "csv" | "md" | "html"): string {
  const base = filename
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 70);
  const withoutExt = base.replace(/\.(csv|md|html|txt)$/i, "") || "neuralfly-file";
  return `${withoutExt}.${kind === "md" ? "md" : kind}`;
}
