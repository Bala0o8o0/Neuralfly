/**
 * WHAT:   Browser smoke tests — "does the app open and show the workspace?"
 * WHY:    Catches broken pages before real users find them.
 * RUN:    npm run test:e2e
 * TOKENS: 0 AI tokens. These tests never send a chat message.
 */
import { expect, test } from "@playwright/test";

test("app loads: logo splash, then the NEURALFLY workspace", async ({ page }) => {
  await page.goto("/");

  // 1) The black loading splash with only the logo shows first.
  await expect(page.getByAltText("NeuralFly").first()).toBeVisible();

  // 2) After ~1.2s the real workspace appears underneath/behind it.
  await expect(page.getByText("NEURALFLY").first()).toBeVisible({
    timeout: 15_000,
  });

  // 3) The top navigation pill (Chat / Backup Models / Agent Builder) is there.
  await expect(page.getByText("Chat", { exact: true }).first()).toBeVisible();
});
