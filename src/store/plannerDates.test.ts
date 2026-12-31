import { describe, expect, it } from "vitest";
import { parseDay } from "../core/planner/dates";
import { releaseFixture, type ReleaseProcess } from "../core/planner/releaseFixture";
import type { ProcessModel } from "../core/process/model";
import { planSyncItems, readReleaseDates, type PlannerDatesDeps } from "./plannerDates";
import type { Connection } from "./connectionStore";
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

describe("the date inputs of a release move (041 FR-013)", () => {
  const range = { start: d("2026-01-05"), end: d("2026-02-01") };

  it.each<ReleaseProcess>(["basic", "agile", "scrum", "cmmi"])(
    "reads the Features and Epics with their children (%s)",
    async (slug) => {
      const fixture = releaseFixture(slug);
      const above = fixture.family.filter((i) => i.level === "card" || i.level === "group");
      const fields = new Map([
        ["My.Start", "dateTime"],
        ["My.Target", "dateTime"],
      ]);
      const loaded = {
        dateFields: { start: "My.Start", target: "My.Target" },
        typeFieldTypes: new Map(above.map((i) => [i.type, fields])),
        levels: { portfolio: [] },
        owners: [],
        sprints: [],
        model: { range, items: [] },
      } as unknown as LoadedPlan;
      const childrenOf = (id: number) =>
        fixture.items.filter((w) => w.fields["System.Parent"] === id);
      const deps = {
        gateway: {
          json: () =>
            Promise.resolve({
              value: above.map((i) => ({
                id: i.id,
                rev: 1,
                fields: { "My.Start": "2026-01-05T00:00:00Z" },
              })),
            }),
        },
        readMissing: (ids: readonly number[]) =>
          Promise.resolve(new Map(ids.map((id) => [id, childrenOf(id)]))),
        childrenRead: () => true,
      } as unknown as PlannerDatesDeps;

      const read = await readReleaseDates(
        deps,
        { org: "org" } as Connection,
        loaded,
        process,
        fixture.family,
      );
      expect(read).toMatchObject({ start: "My.Start", target: "My.Target", range });
      const card = read?.items.find((i) => i.id === 110);
      expect(card?.childIds).toEqual(childrenOf(110).map((w) => w.id));
      expect(card?.start).toBe("2026-01-05T00:00:00Z");

      const off = { ...loaded, dateFields: {} };
      expect(
        await readReleaseDates(deps, { org: "org" } as Connection, off, process, fixture.family),
      ).toBeUndefined();
    },
  );
});
