import { describe, expect, it } from "vitest";
import { parseDay } from "../core/planner/dates";
import type { ProcessModel } from "../core/process/model";
import { planSyncItems, type PlannerDatesDeps } from "./plannerDates";
import type { LoadedPlan } from "./plannerStore";

const d = (iso: string): number => parseDay(iso) as number;
const process: ProcessModel = { types: [], bugTypes: [], hiddenTypes: [] };
const long = { from: d("2026-01-01"), to: d("2026-04-01") };

describe("derived dates and a release-long team (060 FR-013)", () => {
  it("give no place to items on the release iteration, loaded or read", async () => {
    const loaded = {
      release: { kind: "node", path: "P\\R" },
      dateFields: { start: "My.Start", target: "My.Target" },
      typeFieldTypes: new Map([
        [
          "Feat",
          new Map([
            ["My.Start", "dateTime"],
            ["My.Target", "dateTime"],
          ]),
        ],
      ]),
      levels: { requirement: { id: "r", name: "Reqs", types: ["Req"] }, portfolio: [] },
      model: {
        range: { start: d("2026-01-01"), end: d("2026-03-31") },
        items: [
          { id: 10, type: "Feat", level: "card" },
          { id: 1, type: "Req", level: "requirement", parentId: 10, ...long, wholeRelease: true },
          {
            id: 2,
            type: "Req",
            level: "requirement",
            parentId: 10,
            from: d("2026-02-02"),
            to: d("2026-02-14"),
          },
        ],
      },
      dateSources: [{ id: 10, rev: 1, type: "Feat", title: "F" }],
    } as unknown as LoadedPlan;
    const deps = {
      childrenRead: () => true,
      readMissing: () =>
        Promise.resolve(
          new Map([
            [
              10,
              [
                {
                  id: 3,
                  fields: {
                    "System.WorkItemType": "Req",
                    "System.IterationPath": "P\\R",
                  },
                },
              ],
            ],
          ]),
        ),
    } as unknown as PlannerDatesDeps;
    const sprints = [
      {
        team: "K",
        path: "P\\R",
        name: "R",
        start: long.from,
        end: long.to - 1,
        wholeRelease: true as const,
      },
    ];
    const [item] = await planSyncItems(deps, loaded, process, sprints);
    expect(JSON.stringify(item)).toContain("2026-02-02");
    expect(JSON.stringify(item)).toContain("2026-02-13");
    expect(JSON.stringify(item)).not.toContain("2026-03-31");
    expect(JSON.stringify(item)).not.toContain("2026-01-01");
  });
});
