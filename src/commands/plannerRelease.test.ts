import { describe, expect, it, vi } from "vitest";
import { releaseMenuContext } from "../core/planner/releaseMenu";

vi.mock("vscode", () => ({ commands: { registerCommand: vi.fn() }, window: {} }));

async function run(argument: unknown, unlocked = true) {
  const { plannerReleaseCommand } = await import("./plannerRelease");
  const use = vi.fn(() => unlocked);
  const open = vi.fn(async () => {});
  await plannerReleaseCommand({ use, open }, "move")(argument);
  return { use, open };
}
const ctx = releaseMenuContext({ id: 7, level: "group", finished: false }, true);

describe("Move to another release… command", () => {
  it("opens the dialog of the card", async () => {
    expect((await run(ctx)).open).toHaveBeenCalledWith(7, "move");
  });
  it("does nothing when locked, and leaves the lock alone when not run from a card", async () => {
    expect((await run(ctx, false)).open).not.toHaveBeenCalled();
    const other = await run({});
    expect(other.use).not.toHaveBeenCalled();
    expect(other.open).not.toHaveBeenCalled();
  });
});
