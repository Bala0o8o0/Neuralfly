/**
 * WHAT:   Browser tests for the Phase 2 sign-in door.
 * WHY:    Visitors must be sent to /sign-in before touching the workspace.
 * RUN:    npm run test:e2e
 *         Needs Clerk env keys set (see .env.local.example). For THESE tests,
 *         dummy-format keys work: we check the server redirect + our own
 *         headings, never a real login.
 * TOKENS: 0 AI tokens. No chat message is ever sent.
 *
 * Beginner note: test 1 checks the redirect at the SERVER level
 * (maxRedirects: 0 = "show me the redirect, don't follow it"). We do it
 * this way because with dummy keys the Clerk browser widget tries a
 * "handshake" jump to its demo server — real keys don't do that, and the
 * server-level check proves the door lock itself, which is the point.
 */
import { expect, test } from "@playwright/test";

test("server sends signed-out visitors to sign-in", async ({ page }) => {
  // Ask the server for "/" but do NOT follow its answer.
  const response = await page.request.get("/", { maxRedirects: 0 });

  // The door lock (src/proxy.ts) replies "307 Temporary Redirect"...
  expect(response.status()).toBe(307);

  // ...pointing at our sign-in page.
  expect(response.headers()["location"]).toContain("/sign-in");
});

test("sign-in page shows the NeuralFly heading", async ({ page }) => {
  await page.goto("/sign-in");

  await expect(page.getByText("Welcome to NeuralFly")).toBeVisible({
    timeout: 15_000,
  });
});

test("sign-up page is reachable for new users", async ({ page }) => {
  await page.goto("/sign-up");

  await expect(page.getByText("Create your NeuralFly account")).toBeVisible({
    timeout: 15_000,
  });
});
