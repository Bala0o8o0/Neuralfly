import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rateLimitResponse } from "@/lib/rate-limit";
import { resolveCustomBaseUrl } from "@/lib/security/ssrf";

const ModelsRequestSchema = z.object({
  baseUrl: z.string().min(1),
  apiKey: z.string().optional(),
});

function sanitize(message: string, key: string): string {
  const secret = key?.trim();
  const clean =
    secret && secret.length > 6 ? message.split(secret).join("[redacted]") : message;
  return clean.slice(0, 180);
}

/** Pull model IDs out of common OpenAI-compatible list responses. */
function extractModelIds(payload: unknown): string[] {
  if (!payload || typeof payload !== "object") return [];
  const root = payload as Record<string, unknown>;
  const list = Array.isArray(root.data)
    ? root.data
    : Array.isArray(root.models)
      ? root.models
      : Array.isArray(payload)
        ? (payload as unknown[])
        : [];

  const ids = new Set<string>();
  for (const item of list) {
    if (typeof item === "string") {
      if (item.trim()) ids.add(item.trim());
      continue;
    }
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const raw = row.id ?? row.name ?? row.model;
    if (typeof raw === "string" && raw.trim()) ids.add(raw.trim());
  }
  return [...ids].sort((a, b) => a.localeCompare(b)).slice(0, 500);
}

/** List the models that a custom OpenAI-compatible provider offers. */
export async function POST(req: NextRequest) {
  // 🚦 Phase 2: probe limiter (this route calls out to providers).
  const limited = await rateLimitResponse(req, "probe");
  if (limited) return limited;

  let apiKey = "";
  try {
    const parsed = ModelsRequestSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: "Add a base URL first." },
        { status: 400 }
      );
    }
    apiKey = parsed.data.apiKey?.trim() ?? "";

    let baseUrl: string;
    try {
      baseUrl = resolveCustomBaseUrl(parsed.data.baseUrl);
    } catch (err) {
      return NextResponse.json({
        ok: false,
        message:
          err instanceof Error ? err.message : "The base URL is not valid.",
      });
    }

    const headers: Record<string, string> = { Accept: "application/json" };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    let res: Response;
    try {
      res = await fetch(`${baseUrl}/models`, {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(12_000),
      });
    } catch {
      return NextResponse.json({
        ok: false,
        message: "Could not reach the provider. Check the base URL and try again.",
      });
    }

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return NextResponse.json({
        ok: false,
        message: sanitize(
          `The provider refused the model list (status ${res.status}).${text ? ` ${text}` : ""}`,
          apiKey
        ),
      });
    }

    const payload = await res.json().catch(() => null);
    const models = extractModelIds(payload);
    if (models.length === 0) {
      return NextResponse.json({
        ok: false,
        message: "The provider did not list any models. Type the model ID instead.",
      });
    }
    return NextResponse.json({ ok: true, models });
  } catch (err) {
    const raw =
      err instanceof Error ? err.message : "Could not load the model list.";
    return NextResponse.json({ ok: false, message: sanitize(raw, apiKey) });
  }
}
