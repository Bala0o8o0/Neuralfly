import { generateText } from "ai";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildLanguageModel, isSlotConfigured } from "@/lib/ai/providers-server";
import { rateLimitResponse } from "@/lib/rate-limit";
import type { ApiKeySlot } from "@/types/neuralfly";

const ApiKeySlotSchema = z.object({
  id: z.string(),
  slotNumber: z.number(),
  provider: z.enum([
    "openai",
    "gemini",
    "anthropic",
    "grok",
    "groq",
    "openrouter",
    "nvidia",
    "cloudflare",
    "custom",
  ]),
  label: z.string(),
  model: z.string(),
  apiKey: z.string(),
  enabled: z.boolean(),
  baseUrl: z.string().optional(),
  accountId: z.string().optional(),
});

const TestRequestSchema = z.object({
  slot: ApiKeySlotSchema,
});

function sanitize(message: string, key: string): string {
  const secret = key?.trim();
  const clean =
    secret && secret.length > 6 ? message.split(secret).join("[redacted]") : message;
  return clean.slice(0, 220);
}

/** Quick "is this key working?" check for one Backup Models slot. */
export async function POST(req: NextRequest) {
  // 🚦 Phase 2: probe limiter (each test spends a tiny AI call).
  const limited = await rateLimitResponse(req, "probe");
  if (limited) return limited;

  let slot: ApiKeySlot | null = null;
  try {
    const parsed = TestRequestSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: "Invalid test request. Add the key again and try once more." },
        { status: 400 }
      );
    }
    slot = parsed.data.slot;

    if (!isSlotConfigured(slot)) {
      return NextResponse.json({
        ok: false,
        message: "Add an API key (and model) first, then test again.",
      });
    }

    const model = buildLanguageModel(slot);
    await generateText({
      model,
      messages: [{ role: "user", content: "Reply with OK only." }],
      maxOutputTokens: 16,
      temperature: 0,
      abortSignal: AbortSignal.timeout(20_000),
    });

    return NextResponse.json({
      ok: true,
      message: `Connected to ${slot.label} (${slot.model}).`,
    });
  } catch (err) {
    const raw =
      err instanceof Error ? err.message : "The provider did not answer. Try again in a moment.";
    return NextResponse.json({
      ok: false,
      message: sanitize(raw, slot?.apiKey ?? ""),
    });
  }
}
