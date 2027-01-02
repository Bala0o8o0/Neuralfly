/**
 * WHAT:   "Slow down!" limiter for API routes, backed by Upstash Redis.
 * WHY:    Stops spam/abuse and surprise hosting bills. Signed-in users are
 *         counted by account; guests (shouldn't reach APIs) by IP address.
 * RUN:    Automatic inside API routes. Needs UPSTASH_REDIS_REST_URL +
 *         UPSTASH_REDIS_REST_TOKEN env vars (see .env.local.example).
 *         Without them (local dev) the limiter stays OFF and allows all —
 *         that is deliberate, so the app still runs on your PC.
 * TOKENS: 0 AI tokens. Counting only — no AI calls happen here.
 *
 * Beginner note: "fixed window" = a simple counter that resets every
 * minute. Good enough and easy to reason about.
 */
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { NextResponse } from "next/server";

export type RateBucket = "chat" | "upload" | "probe" | "market";

/** Requests allowed per 60 seconds, per user. Adjust here in one place. */
const BUCKETS = {
  chat: { limit: 20, window: "60 s" }, // AI chat turns (the expensive one)
  upload: { limit: 20, window: "60 s" }, // file uploads / ZIP extraction
  probe: { limit: 10, window: "60 s" }, // connection tests + model lists
  market: { limit: 60, window: "60 s" }, // price-watch quotes (cheap)
} as const;

let limiters: Map<RateBucket, Ratelimit> | null = null;

function getLimiter(bucket: RateBucket): Ratelimit | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null; // not configured -> limiter off (local dev)

  limiters ??= new Map();
  const existing = limiters.get(bucket);
  if (existing) return existing;

  const cfg = BUCKETS[bucket];
  const limiter = new Ratelimit({
    redis: Redis.fromEnv(),
    limiter: Ratelimit.fixedWindow(cfg.limit, cfg.window),
    prefix: `neuralfly:${bucket}`,
    analytics: false, // privacy: store counts only, no event analytics
  });
  limiters.set(bucket, limiter);
  return limiter;
}

/** Best-effort client IP from proxy headers (Vercel sets x-forwarded-for). */
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return headers.get("x-real-ip")?.trim() || "unknown";
}

/** Who gets counted: the signed-in account when available, else the IP. */
export function buildRateLimitIdentifier(
  userId: string | null | undefined,
  ip: string,
): string {
  return userId ? `user:${userId}` : `ip:${ip}`;
}

/**
 * Returns null when the request may proceed, or a ready-made 429 response.
 * API routes use it like:
 *   const limited = await rateLimitResponse(req, "chat");
 *   if (limited) return limited;
 */
export async function rateLimitResponse(
  req: Request,
  bucket: RateBucket,
): Promise<NextResponse | null> {
  // Limiter setup itself must NEVER crash the request (Phase 2 fix):
  // a malformed Redis env must fail open, not cause a 500 error page.
  let limiter: Ratelimit | null = null;
  try {
    limiter = getLimiter(bucket);
  } catch (err) {
    console.warn("[rate-limit] setup failed, allowing request:", err);
    return null;
  }
  if (!limiter) return null; // limiter off (no Upstash env) -> allow

  // Who is calling? Clerk session first, IP address as fallback.
  // Loaded lazily + guarded so plain local/unit-test runs never crash.
  let userId: string | undefined;
  try {
    const { auth } = await import("@clerk/nextjs/server");
    userId = (await auth()).userId ?? undefined;
  } catch {
    userId = undefined;
  }

  const identifier = buildRateLimitIdentifier(userId, getClientIp(req.headers));

  try {
    const { success, reset } = await limiter.limit(identifier);
    if (success) return null;

    const retryAfterSec = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
    return NextResponse.json(
      { error: "Too many requests — please wait a minute and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(retryAfterSec) },
      },
    );
  } catch (err) {
    // Redis hiccup? Fail OPEN (let the request through) so a counter
    // outage never takes the whole app down. The log line helps debugging.
    console.warn("[rate-limit] unavailable, allowing request:", err);
    return null;
  }
}
