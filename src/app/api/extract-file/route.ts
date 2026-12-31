import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  extractDocumentText,
  extractZipTextBundle,
  isSupportedImageMime,
  MAX_FILE_TEXT_CHARS,
  MAX_IMAGE_BYTES,
} from "@/lib/ai/files";
import { rateLimitResponse } from "@/lib/rate-limit";
import type { AttachmentPart } from "@/types/neuralfly";

/** Upload route only needs a few seconds on the free plan. */
export const maxDuration = 30;

const ExtractRequestSchema = z.object({
  filename: z.string().min(1).max(200),
  mimeType: z.string().max(120),
  /** Base64 file bytes (without data-URL prefix). */
  base64: z.string().min(16).max(4_200_000),
});

/** 3 MB files become ~4 MB as base64 — safely under Vercel's 4.5 MB body cap. */
const MAX_BYTES = 3 * 1024 * 1024;
const IMAGE_LIMIT = MAX_IMAGE_BYTES;

/** Extract text from a user-attached PDF/Word/text file, or return an image data URL for vision models. */
export async function POST(req: NextRequest) {
  // 🚦 Phase 2: upload limiter (429 if too many uploads per minute).
  const limited = await rateLimitResponse(req, "upload");
  if (limited) return limited;

  try {
    const parsed = ExtractRequestSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid file upload. Please choose the file again." },
        { status: 400 }
      );
    }
    const { filename, mimeType, base64 } = parsed.data;
    const bytes = Buffer.from(base64, "base64");
    if (bytes.byteLength === 0) {
      return NextResponse.json({ error: "That file looks empty." }, { status: 400 });
    }

    if (
      mimeType === "application/zip" ||
      mimeType === "application/x-zip-compressed" ||
      filename.toLowerCase().endsWith(".zip")
    ) {
      if (bytes.byteLength > MAX_BYTES) {
        return NextResponse.json(
          { error: "ZIP is too large. Please attach a project ZIP under 3 MB." },
          { status: 400 }
        );
      }
      const { bundle, files } = await extractZipTextBundle(new Uint8Array(bytes));
      const attachment: AttachmentPart = {
        kind: "zip",
        name: filename,
        mimeType: "application/zip",
        zipText: bundle,
        zipFiles: files,
        text: `Project ZIP with ${files.length} readable file(s): ${files.slice(0, 20).join(", ")}`,
      };
      return NextResponse.json({ attachment });
    }

    if (isSupportedImageMime(mimeType)) {
      if (bytes.byteLength > IMAGE_LIMIT) {
        return NextResponse.json(
          {
            error: `Image is ${(bytes.byteLength / 1024 / 1024).toFixed(1)} MB. Please use an image under 3 MB.`,
          },
          { status: 400 }
        );
      }
      const attachment: AttachmentPart = {
        kind: "image",
        name: filename,
        mimeType,
        dataUrl: `data:${mimeType};base64,${bytes.toString("base64")}`,
      };
      return NextResponse.json({ attachment });
    }

    if (bytes.byteLength > MAX_BYTES) {
      return NextResponse.json(
        {
          error: `File is ${(bytes.byteLength / 1024 / 1024).toFixed(1)} MB. Please attach a file under 3 MB.`,
        },
        { status: 400 }
      );
    }

    const text = await extractDocumentText(new Uint8Array(bytes), mimeType, filename);
    const attachment: AttachmentPart = {
      kind: "file",
      name: filename,
      mimeType,
      text: text.slice(0, MAX_FILE_TEXT_CHARS),
    };
    return NextResponse.json({ attachment });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "We could not read that file. Please try another.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
