import { describe, expect, it } from "vitest";
import { parseDay } from "./dates";
import type { DerivedItem } from "./derivedDates";
import {
  planRelease,
  type ReleaseChoices,
  type ReleaseDates,
  type ReleaseFamily,
  type ReleaseStep,
  type ReleaseTarget,
} from "./releaseMove";
import { releaseFixture, releaseTeams, TARGET_PATH, type ReleaseProcess } from "./releaseFixture";

const d = (iso: string): number => parseDay(iso)!;
const PROCESSES: ReleaseProcess[] = ["basic", "agile", "scrum", "cmmi"];

function family(slug: ReleaseProcess, rootId: number, more: Partial<ReleaseFamily> = {}) {
  return {
    rootId,
    releaseName: "Release 1",
    levelNames: { group: "Epics", card: "Cards", requirement: "Requirements", task: "Tasks" },
    items: releaseFixture(slug).family,
    waiting: [],
    ...more,
  } satisfies ReleaseFamily;
}

const target = (slug: ReleaseProcess, candidates = releaseFixture(slug).candidates) =>
  ({
    path: TARGET_PATH,
    name: "Release 2",
    start: d("2026-02-02"),
    end: d("2026-03-01"),
    candidates,
  }) satisfies ReleaseTarget;

const choose = (more: Partial<ReleaseChoices> = {}): ReleaseChoices => ({
  target: TARGET_PATH,
  parts: {},
  ...more,
});

const ids = (steps: ReleaseStep[]) =>
  steps.map((s) => (s.kind === "create" ? s.ref : `${s.kind}:${String(s.id)}`));

describe("moving a Feature with unstarted and finished work", () => {
  it.each(PROCESSES)("writes it in order (%s)", (slug) => {
    const plan = planRelease(family(slug, 110), target(slug), choose());
    expect(plan.blocked).toBeUndefined();
    // Saved cards: 111 (with its open Task 113) and 112 move; 115 is finished, 116 removed.
    expect(ids(plan.steps)).toEqual(["move:110", "move:111", "move:113", "move:112"]);
    expect(plan.here.map((n) => n.id)).toEqual(slug === "basic" ? [] : [100]);
    expect(plan.counts).toMatchObject({ creates: 0, writes: 4, card: 1, requirement: 2, task: 1 });
    expect(plan.lines.some((l) => l.text.startsWith("#115") && l.label === "stays")).toBe(true);
    if (slug !== "basic") {
      expect(plan.steps[0]).toMatchObject({ to: TARGET_PATH, parent: 900 });
      expect(plan.parts).toMatchObject([{ id: 100, choice: { join: 900 }, canMoveItself: false }]);
    } else {
      expect(plan.parts).toEqual([]);
      expect(plan.steps[0]).not.toHaveProperty("parent");
    }
  });

  it.each(["agile", "scrum", "cmmi"] as const)("copies the Epic with no part (%s)", (slug) => {
    const plan = planRelease(family(slug, 110), target(slug, []), choose());
    expect(plan.steps[0]).toMatchObject({
      kind: "create",
      ref: "copy:100",
      from: 100,
      title: "Checkout",
    });
    expect(plan.steps[1]).toMatchObject({ id: 110, parent: "copy:100" });
    expect(plan.summary).toBe("Writes 4 items, creates 1 · one group in Changes");
  });
});

describe("an Epic already in the target or below it", () => {
  it.each(["agile", "scrum", "cmmi"] as const)("needs no part (%s)", (slug) => {
    for (const iteration of [TARGET_PATH, `${TARGET_PATH}\\Sprint 3`]) {
      const items = releaseFixture(slug).family.map((i) =>
        i.id === 100 ? { ...i, iteration, inRelease: false } : i,
      );
      // Moved: the Feature stays under it. Split: the copy goes under it.
      const move = planRelease(family(slug, 110, { items }), target(slug, []), choose());
      expect(move.parts).toEqual([]);
      expect(move.counts.creates).toBe(0);
      expect(move.steps[0]).toMatchObject({ kind: "move", id: 110 });
      expect(move.steps[0]).not.toHaveProperty("parent");
      expect(move.there).toMatchObject([{ id: 100, mark: "joins", children: [{ id: 110 }] }]);
      const split = planRelease(family(slug, 120, { items }), target(slug, []), choose());
      expect(split.parts.map((p) => p.id)).toEqual([120]);
      expect(split.steps[0]).toMatchObject({ ref: "copy:120", parent: 100 });
      const whole = planRelease(family(slug, 100, { items }), target(slug, []), choose());
      expect(whole.parts.map((p) => p.id)).toEqual([120]);
      expect(ids(whole.steps)).not.toContain("move:100");
    }
  });
});

describe("an Epic outside the release shown", () => {
  const elsewhere = (slug: ReleaseProcess) =>
    releaseFixture(slug).family.map((i) =>
      i.id === 100 ? { ...i, iteration: "Project", inRelease: false } : i,
    );

  it.each(["agile", "scrum", "cmmi"] as const)("keeps its Feature (%s)", (slug) => {
    const items = elsewhere(slug);
    // Even with a possible part in the target: the Feature stays under its Epic.
    const move = planRelease(family(slug, 110, { items }), target(slug), choose());
    expect(move.parts).toEqual([]);
    expect(move.counts.creates).toBe(0);
    expect(move.steps[0]).toMatchObject({ kind: "move", id: 110 });
    expect(move.steps[0]).not.toHaveProperty("parent");
    const split = planRelease(family(slug, 120, { items }), target(slug, []), choose());
    expect(split.parts.map((p) => p.id)).toEqual([120]);
    expect(split.steps[0]).toMatchObject({ ref: "copy:120", parent: 100 });
  });

  it("does not write the dates of the Epic it stays under", () => {
    const items = elsewhere("scrum");
    const type = (id: number) => items.find((i) => i.id === id)!.type;
    const from = d("2026-01-05");
    const at = { from, to: from + 14 };
    const derived: DerivedItem[] = [
      {
        id: 100,
        type: type(100),
        level: "group",
        childIds: [110, 120],
        start: "2025-01-01T00:00:00Z",
        target: "2027-01-01T00:00:00Z",
      },
      { id: 110, type: type(110), level: "card", parentId: 100, childIds: [111] },
      { id: 111, type: type(111), level: "requirement", parentId: 110, ...at },
      { id: 120, type: type(120), level: "card", parentId: 100, childIds: [121] },
      { id: 121, type: type(121), level: "requirement", parentId: 120, ...at },
    ];
    const dates: ReleaseDates = {
      start: "Start",
      target: "Target",
      types: [type(100), type(110)],
      range: { start: from, end: from + 27 },
      teams: releaseTeams,
      sprints: [],
      items: derived,
    };
    const datesOf = (list: typeof items) =>
      planRelease(family("scrum", 110, { items: list, dates }), target("scrum"), choose())
        .steps.filter((s) => s.kind === "dates")
        .map((s) => s.kind === "dates" && s.id);
    expect(datesOf(items)).not.toContain(100);
    // The same Epic in the release loses the Feature, so its dates follow.
    expect(datesOf(releaseFixture("scrum").family)).toContain(100);
  });
});

describe("a Feature with started work", () => {
  it.each(PROCESSES)("is split instead (%s)", (slug) => {
    const plan = planRelease(family(slug, 120), target(slug), choose());
    const bug = slug === "basic" ? [] : ["move:123"];
    expect(ids(plan.steps)).toEqual(["copy:120", "move:122", "move:124", ...bug]);
    expect(plan.steps[1]).toMatchObject({ parent: "copy:120" });
    expect(plan.lines.find((l) => l.label === "split")).toMatchObject({ tone: "warn" });
    expect(plan.lines.find((l) => l.label === "split")?.text).toContain("#121");
  });
});

describe("moving an Epic", () => {
  it.each(["agile", "scrum", "cmmi"] as const)("goes under its part and stays (%s)", (slug) => {
    const plan = planRelease(family(slug, 100), target(slug), choose());
    expect(ids(plan.steps)).toEqual([
      "copy:120",
      "move:110",
      "move:111",
      "move:113",
      "move:112",
      "move:122",
      "move:124",
      "move:123",
    ]);
    expect(plan.steps[0]).toMatchObject({ parent: 900 });
  });

  it.each(["agile", "scrum", "cmmi"] as const)("moves itself with no part (%s)", (slug) => {
    const plan = planRelease(family(slug, 100), target(slug, []), choose());
    expect(ids(plan.steps).slice(0, 3)).toEqual(["copy:120", "move:100", "move:110"]);
    expect(plan.steps[0]).toMatchObject({ parent: 100 });
    expect(plan.steps[2]).not.toHaveProperty("parent");
    expect(plan.parts[0]).toMatchObject({ id: 100, choice: "itself", canMoveItself: true });
    expect(plan.lines.some((l) => l.tone === "warn" && l.text.startsWith("#120"))).toBe(true);
  });
});

describe("splitting a Feature", () => {
  it.each(PROCESSES)("moves what is ticked, never what is started (%s)", (slug) => {
    const plan = planRelease(family(slug, 120), target(slug), choose({ ticked: [121, 122] }));
    expect(plan.mode).toBe("split");
    expect(ids(plan.steps)).toEqual(["copy:120", "move:122", "move:124"]);
    expect(plan.rows.find((r) => r.id === 121)).toMatchObject({ selectable: false, ticked: false });
    expect(plan.rows.find((r) => r.id === 121)?.meta).toMatch(/ · stays$/);
    expect(plan.summary).toMatch(/^Creates 1 item, moves 1 \S.* and 1 Task$/);
    const made = plan.there.flatMap((n) => [n, ...n.children]).find((n) => n.mark === "new");
    expect(made?.children.map((n) => n.id)).toEqual([122]);
  });

  it.each(PROCESSES)("joins its first copy the second time (%s)", (slug) => {
    const { candidates, family: items } = releaseFixture(slug);
    const original = items.find((i) => i.id === 120)!;
    const first = {
      id: 950,
      type: original.type,
      title: "Vouchers",
      teamValue: original.teamValue,
    };
    const plan = planRelease(
      family(slug, 120),
      target(slug, [...candidates, { ...first, finished: false }]),
      choose({ ticked: [122] }),
    );
    expect(plan.counts.creates).toBe(0);
    expect(plan.steps[0]).toMatchObject({ id: 122, parent: 950 });
  });

  it("is off with nothing ticked or no target", () => {
    const none = planRelease(family("agile", 120), target("agile"), choose({ ticked: [] }));
    expect(none.blocked).toBe("nothingTicked");
    const early = planRelease(family("agile", 120), undefined, choose({ ticked: [122] }));
    expect(early.blocked).toBe("noTarget");
    expect(early.rows).toHaveLength(3);
    expect(early.steps).toEqual([]);
  });
});

describe("what blocks", () => {
  it("waits for a choice between equal parts", () => {
    const { candidates } = releaseFixture("agile");
    const two = [...candidates, { ...candidates[0]!, id: 901 }];
    // 900 is the related one, so make neither related.
    const items = releaseFixture("agile").family.map((i) => ({ ...i, related: [] }));
    const base = family("agile", 110, { items });
    const plan = planRelease(base, target("agile", two), choose());
    expect(plan.blocked).toBe("choosePart");
    expect(plan.steps).toEqual([]);
    const chosen = planRelease(
      base,
      target("agile", two),
      choose({ parts: { 100: { join: 901 } } }),
    );
    expect(chosen.steps[0]).toMatchObject({ id: 110, parent: 901 });
    expect(chosen.signature).not.toBe(plan.signature);
  });

  it("needs a title for a copy, takes an edited one", () => {
    const at = (title: string) =>
      planRelease(
        family("scrum", 110),
        target("scrum", []),
        choose({ parts: { 100: { copy: title } } }),
      );
    expect(at("  ").blocked).toBe("emptyTitle");
    expect(at("Checkout two").steps[0]).toMatchObject({ title: "Checkout two" });
  });

  it("has nothing to move when all is started or finished, or the item is finished", () => {
    const items = releaseFixture("agile").family.map((i) =>
      i.id === 111 || i.id === 112 ? { ...i, work: "finished" as const } : i,
    );
    const plan = planRelease(family("agile", 110, { items }), target("agile"), choose());
    expect(plan.blocked).toBe("nothingToMove");
    const done = items.map((i) => (i.id === 110 ? { ...i, work: "finished" as const } : i));
    expect(
      planRelease(family("agile", 110, { items: done }), target("agile"), choose()).blocked,
    ).toBe("nothingToMove");
  });

  it("blocks when a child cannot be read", () => {
    const plan = planRelease(
      family("agile", 110, { unreadable: [999] }),
      target("agile"),
      choose(),
    );
    expect(plan.blocked).toBe("unreadable");
  });

  it("leaves a PBI that is already out of the release, and lists it", () => {
    const items = releaseFixture("agile").family.map((i) =>
      i.id === 112 ? { ...i, inRelease: false } : i,
    );
    const plan = planRelease(family("agile", 110, { items }), target("agile"), choose());
    expect(ids(plan.steps)).not.toContain("move:112");
    expect(plan.lines.find((l) => l.text.startsWith("#112"))?.text).toContain(
      "is not in Release 1",
    );
  });
});

describe("the lines of a move", () => {
  it("say what moves as the dialog does", () => {
    const plan = planRelease(family("agile", 100), target("agile", []), choose());
    expect(plan.lines.map((l) => `${l.label}: ${l.text}`)).toEqual([
      "moves: This Epic, 1 Feature, 3 Requirements and 1 Bug",
      "tasks: 2 not started Tasks go with them",
      "split: #120 Vouchers has started work (#121 Active): it is split, and its 1 not started User Story and 1 Bug go to the copy",
      "stays: #120 Vouchers stays in Release 1, under this Epic",
      "stays: #115 List cards is finished: it stays in Sprint 1, under #110 Saved cards",
    ]);
  });
});

describe("waiting links (FR-010)", () => {
  const waiting = [
    { id: 5, title: "Pay", from: d("2026-01-19"), to: d("2026-02-02"), predecessorIds: [111] },
    { id: 6, title: "Later", from: d("2026-03-02"), to: d("2026-03-16"), predecessorIds: [111] },
  ];
  const late = (to: ReleaseTarget) =>
    planRelease(family("agile", 110, { waiting }), to, choose()).lines.filter(
      (l) => l.tone === "error",
    );

  it("is red when the target starts after the waiting sprint", () => {
    expect(late(target("agile")).map((l) => l.text)).toEqual([
      "#5 Pay stays and waits for #111 Save a card, which moves to Release 2 (from 2 Feb)",
    ]);
  });

  it("says the order is unknown for a target with no dates", () => {
    const { start: _, end: __, ...undated } = target("agile");
    const lines = planRelease(family("agile", 110, { waiting }), undated, choose()).lines.filter(
      (l) => l.label === "order",
    );
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ tone: "warn" });
    expect(lines[0]?.text).toContain("the order is unknown");
  });
});

describe("dates (FR-013)", () => {
  const stamp = (iso: string) => `${iso}T00:00:00Z`;
  const stored = { start: stamp("2026-01-05"), target: stamp("2026-02-01") };

  function dates(slug: ReleaseProcess, sprintTeams: string[]): ReleaseDates {
    const items = releaseFixture(slug).family;
    return {
      start: "My.Start",
      target: "My.Target",
      types: [
        ...new Set(
          items.filter((i) => i.level === "card" || i.level === "group").map((i) => i.type),
        ),
      ],
      range: { start: d("2026-01-05"), end: d("2026-02-01") },
      teams: releaseTeams,
      sprints: sprintTeams.map((team) => ({
        team,
        path: TARGET_PATH,
        name: "Release 2",
        start: d("2026-02-02"),
        end: d("2026-02-15"),
      })),
      items: items.map((i): DerivedItem => ({
        id: i.id,
        type: i.type,
        level: i.level === "task" ? undefined! : i.level,
        ...(i.parentId === undefined ? {} : { parentId: i.parentId }),
        ...(i.from === undefined ? {} : { from: i.from, to: i.to! }),
        ...(i.level === "card" || i.level === "group" ? stored : {}),
      })),
    };
  }
  const run = (slug: ReleaseProcess, root: number, sprintTeams: string[], ticked?: number[]) =>
    planRelease(
      family(slug, root, { dates: dates(slug, sprintTeams) }),
      target(slug),
      choose(ticked ? { ticked } : {}),
    );

  it.each(PROCESSES)("sets the sprint of the movers' teams, else clears (%s)", (slug) => {
    // Saved cards has PBIs of both teams.
    expect(run(slug, 110, ["Web", "Mobile"]).steps[0]).toMatchObject({
      id: 110,
      dates: { start: stamp("2026-02-02"), target: stamp("2026-02-15") },
    });
    const cleared = run(slug, 110, ["Web"]);
    expect(cleared.steps[0]).toMatchObject({ id: 110, dates: "clear" });
    expect(cleared.lines.filter((l) => l.label === "dates")[0]?.text).toBe(
      "#110 loses its dates (5 Jan – 1 Feb)",
    );
  });

  it.each(PROCESSES)("gives what stays its dates without the moved items (%s)", (slug) => {
    // Vouchers keeps only 121, in Sprint 1.
    const plan = run(slug, 120, ["Web"], [122, 123]);
    const kept = { start: stamp("2026-01-05"), target: stamp("2026-01-18") };
    expect(plan.steps.find((s) => s.kind === "dates" && s.id === 120)).toEqual({
      kind: "dates",
      id: 120,
      dates: kept,
    });
    expect(plan.steps.at(-1)?.kind).toBe("dates");
  });

  it("writes none without the date fields", () => {
    const plan = planRelease(family("agile", 110), target("agile"), choose());
    expect(plan.steps.every((s) => s.kind === "move" && s.dates === undefined)).toBe(true);
  });
});
