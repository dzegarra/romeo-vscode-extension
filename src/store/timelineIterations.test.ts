import { describe, expect, it, vi } from "vitest";
import { processModelOf } from "../../test/support/processFixtures";
import { teamOf } from "../../test/support/teamFixtures";
import { readerOver } from "./data/readers";
import { loadIterationItems } from "./timelineIterations";

describe("loadIterationItems", () => {
  const team = teamOf("agile");
  const sprint = team.sprints.find((s) => s.id !== team.current!.id)!;
  const reads = (ids: number[]) => {
    const read = vi.fn(async (want: readonly number[], _shape?: unknown) =>
      want.map((id) => ({
        id,
        rev: 3,
        url: "",
        fields: {
          "System.Title": `t${id}`,
          "System.WorkItemType": "Task",
          "System.State": "New",
          "System.IterationPath": sprint.path,
          "System.AssignedTo": { id: "me" },
        },
      })),
    );
    return {
      meId: "me",
      process: processModelOf("agile"),
      backlogs: new Map(),
      query: vi.fn(async () => ({ ids, asOf: "" })),
      read,
      reader: readerOver("o", (_org, want, shape) => read(want, shape)),
    };
  };

  it("makes one query with the sprint paths and one batch read with relations", async () => {
    const r = reads([5, 6]);
    const out = await loadIterationItems(r, [{ sprint, teams: [team] }]);
    expect(r.query).toHaveBeenCalledTimes(1);
    expect((r.query.mock.calls[0] as unknown as [string])[0]).toContain(sprint.path);
    expect(r.read).toHaveBeenCalledTimes(1);
    expect(r.read.mock.calls[0]).toEqual([[5, 6], { expand: "relations" }]);
    expect([...out.items.keys()]).toEqual([5, 6]);
    expect(out.list.groups).toHaveLength(1);
  });

  it("reads nothing when the sprint has no item of mine", async () => {
    const r = reads([]);
    const out = await loadIterationItems(r, [{ sprint, teams: [team] }]);
    expect(r.read).not.toHaveBeenCalled();
    expect(out.items.size).toBe(0);
  });
});
