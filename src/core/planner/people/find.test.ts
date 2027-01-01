import { describe, expect, it } from "vitest";
import { projectAnswer } from "../../../../test/fixtures";
import { NO_FIND } from "../../find/query";
import {
  findPeople,
  peopleExamples,
  peopleProperties,
  peopleValues,
  type PeopleFindBoard,
  type PeopleFindGroup,
} from "./find";

const ANA = { key: "ana", name: "Ana Núñez" };
const card = (id: number, title: string) => ({ id, title, type: "Story" });

/** A team with two activity groups, then a second team with none. */
const groups: PeopleFindGroup[] = [
  { key: "team|A", section: true, fold: "team|A", lanes: [] },
  {
    key: "A|Dev",
    fold: "A|Dev",
    lanes: [
      {
        key: "bo",
        cells: [
          { items: [card(1, "Export orders"), card(2, "Search"), card(3, "Export again")] },
          { items: [card(4, "Login")] },
        ],
      },
    ],
  },
  {
    key: "A|Test",
    fold: "A|Test",
    lanes: [{ key: "cy", cells: [{ items: [card(5, "Offline")] }] }],
  },
  { key: "team|B", section: true, fold: "team|B", lanes: [] },
];
const items = [
  card(1, "Export orders"),
  card(2, "Search"),
  { ...card(3, "Export again"), assignee: ANA },
  card(4, "Login"),
  card(5, "Offline"),
  card(9, "Nowhere export"),
];
const board: PeopleFindBoard = { groups, items, closed: 2 };
const find = (text: string, b: PeopleFindBoard = board) => findPeople(b, { ...NO_FIND, text });

describe("findPeople (042/FR-017)", () => {
  it("does not search under two characters", () => {
    expect(find("e")).toBeUndefined();
  });

  it("lights the card, its row, its group and its team", () => {
    const result = find("login")!;
    expect([...result.cards]).toEqual([4]);
    expect([...result.lanes]).toEqual(["bo"]);
    expect([...result.groups]).toEqual(["A|Dev", "team|A"]);
    expect([...result.folds]).toEqual(["A|Dev", "team|A"]);
    expect([...result.rows]).toEqual([]);
  });

  it("walks a row from the left, then down, and opens the row for a match behind +N more", () => {
    const result = find("export")!;
    expect(result.targets.map((t) => t.id)).toEqual([1, 3]);
    expect(result.targets.map((t) => t.row)).toEqual([undefined, "bo"]);
    expect(result.targets[0]!.folds).toEqual(["team|A", "A|Dev"]);
    expect([...result.rows]).toEqual(["bo"]);
  });

  it("matches by the assignee, ignoring accents, and by the id", () => {
    expect([...find("nunez")!.cards]).toEqual([3]);
    const ids: PeopleFindBoard = {
      ...board,
      groups: [{ key: "g", lanes: [{ key: "l", cells: [{ items: [card(1204, "x")] }] }] }],
    };
    expect([...find("#20", ids)!.cards]).toEqual([1204]);
  });

  it("takes similar words only when nothing has the ones typed", () => {
    const result = find("exprot")!;
    expect([result.targets.map((t) => t.id), result.similar]).toEqual([[1, 3], true]);
    expect(find("export")!.similar).toBe(false);
  });

  it("does not count a match the board holds but does not draw", () => {
    const result = find("nowhere")!;
    expect(result.hits.size).toBe(0);
    expect(result.undrawn).toBe(true);
    expect(find("zzzz")!.undrawn).toBe(false);
  });

  it("finds nothing in a team that could not be read", () => {
    const result = find("export", { ...board, groups: [groups[3]!], items: [] })!;
    expect(result.hits.size).toBe(0);
    expect(result.folds.size).toBe(0);
  });

  it.each(["basic", "agile", "scrum", "cmmi"] as const)(
    "works on the titles of a %s project",
    (process) => {
      const read = projectAnswer<{ value: { id: number; fields: Record<string, unknown> }[] }>(
        process,
        "workitems.json",
      ).value.map((w) => card(w.id, String(w.fields["System.Title"])));
      const one = read[0]!;
      const result = findPeople(
        {
          groups: [{ key: "g", lanes: [{ key: "l", cells: [{ items: read }] }] }],
          items: read,
          closed: 2,
        },
        { ...NO_FIND, text: one.title },
      )!;
      expect(result.cards.has(one.id)).toBe(true);
    },
  );
});

describe("filters on the Capacity planner (062/FR-002 to FR-013)", () => {
  const filtered: PeopleFindBoard = {
    ...board,
    items: [
      { ...card(1, "Export orders"), state: "Doing", tags: ["api"], effort: 5 },
      { ...card(2, "Search"), type: "Defect", state: "New", badges: ["late"] },
      { ...card(3, "Export again"), state: "Doing", tags: ["API", "web"], assignee: ANA },
      { ...card(4, "Login"), state: "Done", effort: 2 },
      card(5, "Offline"),
      { ...card(9, "Nowhere export"), tags: ["hidden"] },
    ],
    types: [
      { name: "Story", states: [{ name: "New" }, { name: "Doing" }, { name: "Done" }] },
      { name: "Defect", states: [{ name: "New" }] },
    ],
  };
  const tags = (...values: string[]) => [{ property: "tags" as const, values }];
  const by = (filters: Parameters<typeof findPeople>[1]["filters"], text = "") =>
    findPeople(filtered, { text, filters });

  it("lights what passes, behind +N more too, and opens nothing by itself", () => {
    const result = by(tags("api"))!;
    expect([...result.cards]).toEqual([1, 3]);
    expect([...result.rows]).toEqual(["bo"]);
    expect(result.atOnce).toBe(false);
    expect(result.targets.map((t) => t.row)).toEqual([undefined, "bo"]);
  });

  it("adds up with the text, which opens at once", () => {
    const result = by(tags("web"), "export")!;
    expect([...result.cards]).toEqual([3]);
    expect(result.atOnce).toBe(true);
  });

  it("takes several properties with AND", () => {
    const result = by([
      { property: "type", values: ["Story"] },
      { property: "state", values: ["Doing"] },
      { property: "effort", values: [], from: 4 },
    ])!;
    expect([...result.cards]).toEqual([1]);
  });

  it("offers no Assignee, and nothing without a card", () => {
    expect(peopleProperties(filtered)).toEqual(["type", "state", "tags", "badges", "effort"]);
    expect(peopleProperties({ ...filtered, groups: [] })).toEqual([]);
    expect(
      peopleProperties({ ...filtered, typesWith: { effort: [] }, items: [card(1, "x")] }),
    ).toEqual(["type", "tags", "badges"]);
  });

  it("counts the cards drawn, in the process's order, without No sprint", () => {
    expect(peopleValues(filtered, "type").rows.map((r) => [r.key, r.count])).toEqual([
      ["Defect", 1],
      ["Story", 4],
    ]);
    expect(peopleValues(filtered, "state").rows.map((r) => r.key)).toEqual([
      "New",
      "Doing",
      "Done",
    ]);
    expect(peopleValues(filtered, "tags").rows.map((r) => [r.key, r.count])).toEqual([
      ["api", 2],
      ["web", 1],
    ]);
    expect(peopleValues(filtered, "badges").rows.map((r) => r.key)).toEqual(["late"]);
  });
});

describe("peopleExamples", () => {
  it("come from the cards drawn, and find them", () => {
    const examples = peopleExamples(board);
    expect(examples).toEqual(["Search", "Ana Núñez"]);
    for (const text of examples) expect(find(text)!.cards.size).toBeGreaterThan(0);
  });
});
