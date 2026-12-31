import { describe, expect, it, vi } from "vitest";
import { releaseMenuContext } from "../core/planner/releaseMenu";

vi.mock("vscode", () => ({ commands: { registerCommand: vi.fn() }, window: {} }));

async function run(argument: unknown, unlocked = true, mode: "move" | "split" = "move") {
  const { plannerReleaseCommand } = await import("./plannerRelease");
  const use = vi.fn(() => unlocked);
  const open = vi.fn(async () => {});
  await plannerReleaseCommand({ use, open }, mode)(argument);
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

describe("Split into another release… command", () => {
  const feature = releaseMenuContext({ id: 8, level: "card", finished: false }, true);

  it("opens the split of a Feature card, not when locked", async () => {
    expect((await run(feature, true, "split")).open).toHaveBeenCalledWith(8, "split");
    expect((await run(feature, false, "split")).open).not.toHaveBeenCalled();
  });
  it("never splits an Epic or a finished card", async () => {
    const finished = releaseMenuContext({ id: 8, level: "card", finished: true }, true);
    for (const argument of [ctx, finished]) {
      const { use, open } = await run(argument, true, "split");
      expect(use).not.toHaveBeenCalled();
      expect(open).not.toHaveBeenCalled();
    }
  });
});
