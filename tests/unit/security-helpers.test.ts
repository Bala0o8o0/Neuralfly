/**
 * WHAT:   Tests for the small security helper functions.
 * WHY:    These helpers stop private-network poking (SSRF) and
 *         code-smuggling through the calculator.
 * RUN:    npm test
 * TOKENS: 0 AI tokens. Pure functions, no network calls in these tests.
 */
import { describe, expect, it } from "vitest";
import { evaluateSafeMath } from "@/lib/security/safe-math";
import {
  assertSafePublicUrl,
  isPrivateOrReservedIp,
  resolveCustomBaseUrl,
} from "@/lib/security/ssrf";

describe("safe math — numbers only, never code", () => {
  it("does normal maths with correct order", () => {
    expect(evaluateSafeMath("2 + 3 * 4")).toBe(14);
    expect(evaluateSafeMath("(2 + 3) * 4")).toBe(20);
    expect(evaluateSafeMath("sqrt(16)")).toBe(4);
  });

  it("rejects division by zero", () => {
    expect(() => evaluateSafeMath("1 / 0")).toThrow(/Division by zero/);
  });

  it("rejects code-smuggling attempts (no eval anywhere)", () => {
    expect(() => evaluateSafeMath("process.exit(1)")).toThrow();
    expect(() => evaluateSafeMath("eval('1+1')")).toThrow();
  });
});

describe("SSRF guard — private addresses are blocked", () => {
  it("flags loopback, home-network and cloud-metadata IPs", () => {
    expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true); // your own machine
    expect(isPrivateOrReservedIp("10.1.2.3")).toBe(true); // private network
    expect(isPrivateOrReservedIp("192.168.1.1")).toBe(true); // home router
    expect(isPrivateOrReservedIp("169.254.169.254")).toBe(true); // cloud secrets!
    expect(isPrivateOrReservedIp("::1")).toBe(true); // IPv6 loopback
  });

  it("allows normal public IPs", () => {
    expect(isPrivateOrReservedIp("8.8.8.8")).toBe(false);
    expect(isPrivateOrReservedIp("1.1.1.1")).toBe(false);
  });

  it("rejects private/localhost URLs before any network call", async () => {
    await expect(assertSafePublicUrl("http://127.0.0.1/admin")).rejects.toThrow();
    await expect(assertSafePublicUrl("http://localhost:3000/")).rejects.toThrow();
    await expect(assertSafePublicUrl("http://10.0.0.5/")).rejects.toThrow();
  });
});

describe("custom base URL — local AI allowed, cloud metadata blocked", () => {
  it("blocks the cloud metadata endpoint", () => {
    expect(() => resolveCustomBaseUrl("http://169.254.169.254/latest")).toThrow(
      /Metadata/,
    );
  });

  it("adds /v1 to a normal provider URL", () => {
    expect(resolveCustomBaseUrl("https://api.example.com")).toBe(
      "https://api.example.com/v1",
    );
  });

  it("still allows your own PC (Ollama-style local AI, by design)", () => {
    expect(resolveCustomBaseUrl("http://localhost:11434")).toBe(
      "http://localhost:11434/v1",
    );
  });
});
