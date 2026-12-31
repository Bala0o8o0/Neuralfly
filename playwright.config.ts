/**
 * WHAT:   Settings for Playwright (browser tests that click like a human).
 * WHY:    Proves the real app page loads and shows the workspace.
 * RUN:    npm run test:e2e        (first time only: npx playwright install chromium)
 * TOKENS: 0 AI tokens. End-to-end tests must never call a real AI model.
 * NOTE:   Phase 2 — the dev server needs Clerk env keys (real ones, or
 *         dummy-format test keys — see .env.local.example) because the
 *         app now redirects signed-out visitors to /sign-in.
 *
 * Beginner note: Playwright opens a real Chrome/Chromium window,
 * loads your app, and checks what a user would see.
 */
import { defineConfig, devices } from "@playwright/test";

const PORT = 3000;
const baseURL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  // Keep a screenshot/video only when a test fails — handy for debugging.
  use: {
    baseURL,
    trace: "on-first-retry",
    // Use the Google Chrome already installed on this PC (no big download).
    // On CI/Vercel runners without Chrome: remove this line and run
    // `npx playwright install chromium` once instead.
    channel: "chrome",
  },
  projects: [
    {
      name: "chromium-desktop",
      use: {
        ...devices["Desktop Chrome"],
        // Desktop size: the app shows a "not for mobile" screen on phones.
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
  // Starts your dev server automatically for the tests, then closes it.
  webServer: {
    command: "npm run dev",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
