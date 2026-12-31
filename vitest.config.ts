/**
 * WHAT:   Settings for Vitest (fast unit tests that run in Node, no browser).
 * WHY:    Proves server-side locks work — e.g. approval gate blocks actions.
 * RUN:    npm test
 * TOKENS: 0 AI tokens. Tests use mocks (fake answers), never call a real AI.
 *
 * Beginner note: a "unit test" = a tiny script that calls one function
 * and checks the result. It never changes the real app.
 */
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Lets tests import app code the same way the app does: "@/lib/..."
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    // "node" = run like a server script, no browser window needed.
    environment: "node",
    // Only look for tests inside our tests/ folder.
    include: ["tests/**/*.test.ts"],
  },
});
