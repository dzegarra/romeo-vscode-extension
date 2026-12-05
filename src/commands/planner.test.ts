import { describe, expect, it } from "vitest";

// `vscode` is not importable in Node: the command module is tested through its pure part only.
import { vi } from "vitest";
vi.mock("vscode", () => ({ commands: { registerCommand: vi.fn() } }));

describe("plannerCommandId", () => {
  it("takes a positive whole number only", async () => {
    const { plannerCommandId } = await import("./planner");
    expect(plannerCommandId(42)).toBe(42);
    for (const bad of [undefined, 0, -1, 1.5, "42", NaN, {}]) {
      expect(plannerCommandId(bad)).toBeUndefined();
    }
  });
});
