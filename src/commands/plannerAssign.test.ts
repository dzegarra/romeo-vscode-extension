import { describe, expect, it, vi } from "vitest";
import { assignMenuContext } from "../core/planner/people/assignMenu";

vi.mock("vscode", () => ({ commands: { registerCommand: vi.fn() }, window: {} }));

async function run(argument: unknown, opts: { editing?: boolean; pick?: number | undefined } = {}) {
  const { plannerAssignCommand } = await import("./plannerAssign");
  const assigned: [readonly number[], string][] = [];
  const pick = vi.fn(async (_rows: unknown, _title: string) => opts.pick);
  await plannerAssignCommand({
    editing: () => opts.editing ?? true,
    item: () => ({ team: "A", sprint: "P\\S7", activity: "Dev" }),
    capacity: () => ({ availability: [], loads: [], velocity: [] }),
    people: async () => [
      { team: "A", signIn: "ann@x", name: "Ann" },
      { team: "A", signIn: "bo@x", name: "Bo" },
    ],
    pick,
    assign: async (ids, who) => void assigned.push([ids, who]),
  })(argument);
  return { assigned, pick };
}
const ctx = (ids: number[]) => assignMenuContext(ids, { planEditing: true, pbiMode: true });

describe("Assign to… command", () => {
  it("gives the picked cards to the picked person in one call", async () => {
    const { assigned, pick } = await run(ctx([3, 4]), { pick: 1 });
    expect(pick.mock.calls[0]?.[1]).toBe("Assign 2 items to…");
    expect(assigned).toEqual([[[3, 4], "bo@x"]]);
  });
  it("does nothing when cancelled, locked or run outside a card", async () => {
    expect((await run(ctx([3]))).assigned).toEqual([]);
    expect((await run(ctx([3]), { editing: false, pick: 0 })).pick).not.toHaveBeenCalled();
    expect((await run({}, { pick: 0 })).pick).not.toHaveBeenCalled();
  });
});
