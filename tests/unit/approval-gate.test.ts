/**
 * WHAT:   Proves the "May I?" approval gate actually blocks actions.
 * WHY:    The AI must NEVER save notes, draft mail, create events,
 *         run code, or flip smart-home devices without the user's Yes.
 *         These tests call the real tool code with approval = No / missing.
 * RUN:    npm test
 * TOKENS: 0 AI tokens. Fake approval answers only — no network, no AI.
 *
 * How to read a test: "arrange (setup) -> act (call) -> expect (check)".
 */
import { describe, expect, it, vi } from "vitest";
import { buildAgentTools } from "@/lib/ai/tools";
import type { ToolPermission } from "@/types/neuralfly";

/** Call one tool's execute function directly (skips the AI model entirely). */
async function runTool(
  tools: Record<string, unknown>,
  name: string,
  input: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const tool = tools[name] as {
    execute: (i: Record<string, unknown>, o: unknown) => Promise<unknown>;
  };
  return (await tool.execute(input, {})) as Record<string, unknown>;
}

const enabled = (...names: ToolPermission[]) => ({ enabledTools: names });

describe("approval gate — save_note", () => {
  it("blocks saving when there is no approver at all", async () => {
    const tools = buildAgentTools(enabled("actions"));
    const result = await runTool(tools, "save_note", {
      title: "Test note",
      body: "Hello",
    });
    expect(result.saved).toBe(false);
    expect(result.approved).toBe(false);
  });

  it("blocks saving when the user clicks Skip, and asks exactly once", async () => {
    // Fake user who always clicks "Skip". The parameter type tells
    // TypeScript (and you) exactly what the approval request looks like.
    const ask = vi.fn(
      async (_req: { toolName: string; label: string; detail: string }) =>
        false,
    );
    const tools = buildAgentTools({
      ...enabled("actions"),
      requestApproval: ask,
    });

    const result = await runTool(tools, "save_note", {
      title: "Test note",
      body: "Hello",
    });

    expect(result.saved).toBe(false);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0]?.[0]?.toolName).toBe("save_note");
  });

  it("allows saving only after an explicit Yes", async () => {
    const tools = buildAgentTools({
      ...enabled("actions"),
      requestApproval: async () => true, // fake user: "Yes"
    });

    const result = await runTool(tools, "save_note", {
      title: "Test note",
      body: "Hello",
    });

    expect(result.saved).toBe(true);
    expect(result.approved).toBe(true);
    expect(result.title).toBe("Test note");
  });
});

describe("approval gate — smart home", () => {
  it("never sends a device command without approval", async () => {
    const tools = buildAgentTools(enabled("smarthome"));
    const result = await runTool(tools, "home_control", {
      entityId: "light.kitchen",
      action: "turn_on",
    });
    // Skipped BEFORE any network call to Home Assistant happens.
    expect(result.approved).toBe(false);
    expect(String(result.message)).toMatch(/skipped/i);
  });

  it("rejects dangerous device types before even asking", async () => {
    const ask = vi.fn(async () => true);
    const tools = buildAgentTools({
      ...enabled("smarthome"),
      requestApproval: ask,
    });

    // A door lock must never be controllable from chat.
    await expect(
      runTool(tools, "home_control", {
        entityId: "lock.front_door",
        action: "turn_on",
      }),
    ).rejects.toThrow(/Only light\/switch\/fan\/climate\/cover/);
    expect(ask).not.toHaveBeenCalled(); // rejected before approval step
  });
});

describe("approval gate — code runner & Google actions", () => {
  it("never starts the code sandbox without approval", async () => {
    const tools = buildAgentTools({
      ...enabled("code"),
      toolKeys: { e2b: "test" }, // fake key: only used to pass the "connected?" check
    });
    const result = await runTool(tools, "run_code", {
      language: "python",
      code: "print('hello')",
    });
    // If the sandbox had started, this would have hit the network instead.
    expect(result.approved).toBe(false);
  });

  it("never creates a Gmail draft without approval", async () => {
    const tools = buildAgentTools(enabled("gmail"));
    const result = await runTool(tools, "gmail_draft_reply", {
      to: "john@example.com",
      subject: "Hi",
      body: "Hello",
    });
    expect(result.approved).toBe(false);
  });

  it("never creates a calendar event without approval", async () => {
    const tools = buildAgentTools(enabled("calendar"));
    const result = await runTool(tools, "calendar_create", {
      summary: "Team lunch",
      start: "2026-01-01T12:00:00Z",
      end: "2026-01-01T13:00:00Z",
    });
    expect(result.approved).toBe(false);
  });
});
