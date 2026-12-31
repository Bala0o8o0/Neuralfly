/**
 * WHAT:   Phase 2 checks — rate-limit identity + safety headers.
 * WHY:    The limiter must count signed-in users by account (fair), and
 *         guests by IP. Headers must be present on every response.
 * RUN:    npm test
 * TOKENS: 0 AI tokens. No network: Upstash env is removed for the
 *         "limiter off" test, so nothing leaves the machine.
 */
import { afterEach, describe, expect, it } from "vitest";
import {
  buildRateLimitIdentifier,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";
import nextConfig from "../../next.config";

describe("rate-limit identity", () => {
  it("prefers the signed-in account over the IP address", () => {
    expect(buildRateLimitIdentifier("user_123", "1.2.3.4")).toBe(
      "user:user_123",
    );
  });

  it("falls back to IP for guests / missing session", () => {
    expect(buildRateLimitIdentifier(null, "1.2.3.4")).toBe("ip:1.2.3.4");
    expect(buildRateLimitIdentifier(undefined, "1.2.3.4")).toBe("ip:1.2.3.4");
  });

  it("reads the first IP from x-forwarded-for (Vercel proxy header)", () => {
    const headers = new Headers({
      "x-forwarded-for": "203.0.113.7, 70.41.3.18",
    });
    expect(getClientIp(headers)).toBe("203.0.113.7");
  });

  it("uses x-real-ip, then 'unknown', when no forwarded header exists", () => {
    expect(getClientIp(new Headers({ "x-real-ip": "198.51.100.9" }))).toBe(
      "198.51.100.9",
    );
    expect(getClientIp(new Headers())).toBe("unknown");
  });
});

describe("rate limiter switches off cleanly without Upstash env (local dev)", () => {
  const saved = {
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
  };

  afterEach(() => {
    if (saved.url === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = saved.url;
    if (saved.token === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = saved.token;
  });

  it("allows the request (returns null) when Upstash is not configured", async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;

    const req = new Request("http://localhost/api/chat", { method: "POST" });
    await expect(rateLimitResponse(req, "chat")).resolves.toBeNull();
  });
});

describe("browser safety headers (next.config.ts)", () => {
  it("sets nosniff + frame protection + referrer policy on all routes", async () => {
    const headerSets = await nextConfig.headers?.();
    const all = (headerSets ?? []).flatMap((s) => s.headers);
    const byKey = new Map(all.map((h) => [h.key, h.value]));

    expect(byKey.get("X-Content-Type-Options")).toBe("nosniff");
    expect(byKey.get("X-Frame-Options")).toBe("DENY");
    expect(byKey.get("Referrer-Policy")).toContain("strict-origin");
  });
});
