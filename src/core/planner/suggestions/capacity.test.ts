import { describe, expect, it } from "vitest";
import type { PlannerItem } from "../items";
import type { Availability } from "../people/availability";
import type { LoadItem } from "../people/load";
import type { TeamSprint } from "../release";
import { findSuggestions } from "./find";
import { LoadBook, type LoadData } from "./loadBook";
import { isLatePair, linkPairs } from "./places";
import type { Suggestion, SuggestionEdit } from "./types";

const sprints: TeamSprint[] = [1, 2, 3].map((n) => ({
  team: "Team",
  path: `P\\R\\S${String(n)}`,
  name: `S${String(n)}`,
  start: n * 10,
  end: n * 10 + 9,
}));
const path = (n: number): string => `P\\R\\S${String(n)}`;

interface Row {
  id: number;
  sprint: number;
  amount?: number;
  who?: string;
  more?: Partial<PlannerItem>;
}

const item = ({ id, sprint, amount, who, more }: Row): PlannerItem => ({
  id,
  rev: 1,
  type: "t",
  title: `Item ${String(id)}`,
  state: "Open",
  level: "requirement",
  tone: "new",
  open: true,
  team: "Team",
  iterationPath: path(sprint),
  from: sprint * 10,
  to: sprint * 10 + 10,
  outside: false,
  predecessorIds: [],
  successorIds: [],
  ...(amount === undefined ? {} : { effort: amount }),
  ...(who ? { assignee: { key: who, name: who.toUpperCase() } } : {}),
  ...more,
});

/** Days of capacity per person, the same in every sprint. */
type People = Record<string, { days: number; activity?: string }>;

const dataOf = (rows: readonly Row[], people: People): LoadData => ({
  mode: "pbiEstimates",
  conversion: { kind: "ratio", unitsPerDay: 1, focus: 1, hoursPerDay: 8 },
  availability: Object.entries(people).flatMap(([person, p]) =>
    sprints.map((s): Availability => ({
      person,
      team: "Team",
      sprint: s.path,
      hours: { [p.activity ?? "X"]: p.days * 8 },
      daysOff: [],
    })),
  ),
  loads: rows.map((r) => ({
    team: "Team",
    sprint: path(r.sprint),
    item: {
      id: r.id,
      category: "Proposed",
      ...(r.amount === undefined ? {} : { amount: r.amount }),
      ...(r.who ? { assignee: r.who } : {}),
    } as LoadItem,
  })),
  velocity: [],
  activities: ["X", "Y"],
  itemActivities: Object.fromEntries(rows.map((r) => [String(r.id), "X"])),
});

const find = (rows: readonly Row[], people: People): Suggestion[] => {
  const data = dataOf(rows, people);
  const load = LoadBook.of(data, sprints, 10);
  return findSuggestions({
    items: rows.map(item),
    sprints,
    today: 10,
    ...(load ? { load } : {}),
    itemActivities: data.itemActivities,
  }).filter((s) => s.kind === "capacity");
};

const edits = (card: Suggestion | undefined): SuggestionEdit[] =>
  card?.options.map((o) => o.edit) ?? [];

const over: Row[] = [
  { id: 1, sprint: 1, amount: 3, who: "a" },
  { id: 2, sprint: 1, amount: 2, who: "a" },
  { id: 3, sprint: 1, amount: 5, who: "a" },
];
const team: People = { a: { days: 8 }, b: { days: 9 } };

describe("capacity suggestions", () => {
  it("proposes the smallest item that fixes it, later or to someone with room", () => {
    const [card, ...rest] = find(over, team);
    expect(rest).toEqual([]);
    expect(card?.title).toBe("A is 2 over in S1 (10 of 8)");
    expect(card?.targetIds).toEqual([2]);
    expect(edits(card)).toEqual([
      { type: "move", id: 2, sprint: path(2) },
      { type: "assign", id: 2, person: "b" },
    ]);
    expect(card?.options[0]?.impact).toEqual(["Over capacity 1 → 0"]);
  });

  it("takes the largest when none fixes it alone", () => {
    const rows = [1, 2, 3].map((id): Row => ({ id, sprint: 1, amount: id + 3, who: "a" }));
    expect(find(rows, team)[0]?.targetIds).toEqual([3]);
  });

  it("says why when only started or unestimated items are there", () => {
    const [card] = find(
      [
        { id: 1, sprint: 1, amount: 9, who: "a", more: { tone: "committed" } },
        { id: 2, sprint: 1, who: "a" },
      ],
      team,
    );
    expect(card?.options).toEqual([]);
    expect(card?.why).toContain("Nothing here can move");
  });

  it("says why when the item has nowhere to go", () => {
    const full = [2, 3].map((n): Row => ({ id: 10 + n, sprint: n, amount: 8, who: "a" }));
    const [card] = find([{ id: 1, sprint: 1, amount: 9, who: "a" }, ...full], {
      a: { days: 8 },
      b: { days: 9, activity: "Y" },
    });
    expect(card?.options).toEqual([]);
    expect(card?.why).toContain("no later sprint has room for it");
    expect(card?.why).toContain("nobody else has room for it in X");
  });

  it("moves a pool's item later only", () => {
    const rows: Row[] = [
      { id: 1, sprint: 1, amount: 6 },
      { id: 2, sprint: 1, amount: 4 },
    ];
    const [card] = find(rows, { a: { days: 8 } });
    expect(card?.title).toBe("The X pool is 2 over in S1 (10 of 8)");
    expect(edits(card)).toEqual([{ type: "move", id: 2, sprint: path(2) }]);
  });

  it("gives no card without a load book", () => {
    expect(findSuggestions({ items: over.map(item), sprints, today: 10 })).toEqual([]);
  });

  it("no option puts anyone over or creates a late pair (SC-002)", () => {
    const people: People = { a: { days: 6 }, b: { days: 7 }, c: { days: 5 } };
    let seed = 7;
    const next = (n: number): number => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    };
    let checked = 0;
    for (let plan = 0; plan < 60; plan++) {
      const rows: Row[] = Array.from({ length: 14 }, (_, i) => {
        const who = ["a", "b", "c", undefined][next(4)];
        return {
          id: i + 1,
          sprint: next(3) + 1,
          amount: next(5) + 1,
          ...(who ? { who } : {}),
          more: i % 3 === 1 ? { predecessorIds: [i] } : {},
        };
      });
      const state = (list: readonly Row[]) => {
        const book = LoadBook.of(dataOf(list, people), sprints, 10)!;
        const items = new Map(list.map((r) => [r.id, item(r)]));
        return {
          excess: new Map(
            book.overCells().map((c) => [`${c.who}|${c.sprint}`, c.load - c.capacity]),
          ),
          late: [...linkPairs([...items.values()]).values()]
            .flat()
            .filter(([p, s]) => isLatePair(items.get(p), items.get(s)))
            .map((pair) => pair.join(">")),
        };
      };
      const before = state(rows);
      for (const edit of find(rows, people).flatMap(edits)) {
        const after = state(
          rows.map((r): Row => {
            if (edit.type === "move" && edit.id === r.id)
              return { ...r, sprint: Number(edit.sprint.at(-1)) };
            if (edit.type === "assign" && edit.id === r.id) return { ...r, who: edit.person };
            return r;
          }),
        );
        for (const [cell, excess] of after.excess)
          expect(excess).toBeLessThanOrEqual(before.excess.get(cell) ?? 0);
        for (const pair of after.late) expect(before.late).toContain(pair);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});
