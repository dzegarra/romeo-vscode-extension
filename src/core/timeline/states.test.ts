import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS } from "../../../test/fixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import type { ProcessModel, StateInfo } from "../process/model";
import { buildAxis } from "./axis";
import { hex } from "./color";
import { stateSpans, taskNotStartedLook, taskTimes, type StateUpdate } from "./states";
import type { StateCategory } from "../answers";

const SLUGS = PROJECT_SLUGS.filter((s) => ["basic", "agile", "scrum", "cmmi"].includes(s));
const iso = (d: number, h = 10): string => new Date(2026, 10, d, h).toISOString();
const axisFor = (showWeekends = false, now = new Date(2026, 10, 18, 12)) =>
  buildAxis({
    iterations: [{ id: "a", name: "S", start: "2026-11-09", finish: "2026-11-20" }],
    workingDays: [1, 2, 3, 4, 5],
    now,
    showWeekends,
  })!;

/** A type of the process with a state of every wanted category: names come from the metadata. */
function pick(model: ProcessModel, wanted: StateCategory[]) {
  for (const t of model.types) {
    const states = wanted.map((c) => t.states.find((s) => s.category === c));
    if (states.every(Boolean)) return { type: t.name, states: states as StateInfo[] };
  }
  throw new Error("no type has all categories");
}

const up = (rev: number, state: string, when: string, who = "Ana Test"): StateUpdate => ({
  rev,
  revisedBy: { displayName: who },
  revisedDate: when,
  fields: { "System.State": { newValue: state } },
});

describe.each(SLUGS)("stateSpans on %s", (slug) => {
  const model = processModelOf(slug);
  const { type, states } = pick(model, ["Proposed", "InProgress", "Completed"]);
  const [proposed, active, done] = states as [StateInfo, StateInfo, StateInfo];
  const axis = axisFor();
  const base = {
    type,
    state: active.name,
    model,
    days: axis.days,
    now: new Date(2026, 10, 18, 12),
  };

  it("Proposed is not started, InProgress open to now", () => {
    const r = stateSpans({
      ...base,
      updates: [up(1, proposed.name, iso(9)), up(2, active.name, iso(11))],
    });
    expect(r.approximate).toBe(false);
    expect(r.spans).toHaveLength(2);
    expect(r.spans[0]).toMatchObject({
      label: proposed.name,
      notStarted: "light",
      from: expect.closeTo(2.4, 0), // 2 margin days before the sprint
    });
    expect(r.spans[0]?.colour).toBe(hex(proposed.color));
    expect(r.spans[1]).toMatchObject({ label: active.name, kind: "state" });
    expect(r.spans[1]?.notStarted).toBeUndefined();
    expect(r.spans[1]?.colour).toBe(hex(active.color));
    expect(r.spans[1]?.to).toBeCloseTo(axis.now ?? -1, 5);
    expect(r.spans[0]?.to).toBeCloseTo(r.spans[1]?.from ?? -1, 5);
    expect(r.marks).toEqual([]);
  });

  it("Completed is a round badge with nothing after it", () => {
    const r = stateSpans({
      ...base,
      state: done.name,
      updates: [
        up(1, proposed.name, iso(9)),
        up(2, active.name, iso(10)),
        up(3, done.name, iso(13), "Bo Test"),
      ],
    });
    expect(r.spans.map((s) => s.label)).toEqual([proposed.name, active.name]);
    const finish = r.marks[0];
    expect(finish).toMatchObject({ kind: "finish", count: 1, tone: "ok" });
    expect(finish?.tooltip).toEqual([done.name, iso(13).slice(0, 10), "Bo Test"]);
    expect(r.spans.at(-1)?.to).toBeCloseTo(finish?.at ?? -1, 5);
  });

  it("the latest revision (9999 date) takes its ChangedDate", () => {
    const latest: StateUpdate = {
      rev: 2,
      revisedDate: "9999-01-01T00:00:00Z",
      fields: {
        "System.State": { newValue: active.name },
        "System.ChangedDate": { newValue: iso(12) },
      },
    };
    const r = stateSpans({
      ...base,
      updates: [up(1, proposed.name, iso(9)), latest],
    });
    expect(r.spans).toHaveLength(2);
    expect(r.spans[1]?.from).toBeGreaterThan(2.9);
  });

  it("no history: the state now since its change date, approximate", () => {
    const r = stateSpans({
      ...base,
      stateChangedAt: iso(12),
      createdAt: iso(2),
    });
    expect(r.approximate).toBe(true);
    expect(r.spans).toHaveLength(1);
    expect(r.spans[0]).toMatchObject({ label: active.name, approximate: true });
    expect(stateSpans({ ...base }).spans).toEqual([]);
    expect(stateSpans({ ...base, stateChangedAt: "nonsense" }).spans).toEqual([]);
  });
});

describe("stateSpans edge cases", () => {
  const model = processModelOf("agile");
  const { type, states } = pick(model, ["Proposed", "InProgress", "Removed"]);
  const [proposed, active, removed] = states as [StateInfo, StateInfo, StateInfo];

  it("a removed item has a badge without tone", () => {
    const axis = axisFor();
    const r = stateSpans({
      type,
      state: removed.name,
      model,
      days: axis.days,
      now: new Date(2026, 10, 18, 12),
      updates: [up(1, proposed.name, iso(9)), up(2, removed.name, iso(11))],
    });
    expect(r.marks[0]?.tone).toBeUndefined();
    expect(r.spans).toHaveLength(1);
  });

  it("an unknown state is neutral and keeps its name", () => {
    const axis = axisFor();
    const r = stateSpans({
      type,
      state: "Zzz",
      model,
      days: axis.days,
      now: new Date(2026, 10, 18, 12),
      updates: [up(1, active.name, iso(9)), up(2, "Zzz", iso(11))],
    });
    expect(r.spans[1]).toMatchObject({ label: "Zzz" });
    expect(r.spans[1]?.colour).toBeUndefined();
    expect(r.spans[1]?.notStarted).toBeUndefined();
  });

  it("a moment on a weekend moves to the next working day, unless weekends are shown", () => {
    const sat = new Date(2026, 10, 14, 10).toISOString();
    const hidden = axisFor(false);
    const shown = axisFor(true);
    const run = (axis: typeof hidden) =>
      stateSpans({
        type,
        state: active.name,
        model,
        days: axis.days,
        now: new Date(2026, 10, 18, 12),
        updates: [up(1, proposed.name, iso(10)), up(2, active.name, sat)],
      });
    const monday = hidden.days.findIndex((d) => d.date === "2026-11-16");
    expect(run(hidden).spans[1]?.from).toBe(monday);
    const satIdx = shown.days.findIndex((d) => d.date === "2026-11-14");
    expect(run(shown).spans[1]?.from).toBeGreaterThan(satIdx);
    expect(run(shown).spans[1]?.from).toBeLessThan(satIdx + 1);
  });

  it("a span that would be empty after the move is dropped", () => {
    const axis = axisFor();
    const r = stateSpans({
      type,
      state: active.name,
      model,
      days: axis.days,
      now: new Date(2026, 10, 18, 12),
      updates: [
        up(1, proposed.name, new Date(2026, 10, 14, 9).toISOString()),
        up(2, active.name, new Date(2026, 10, 15, 9).toISOString()),
      ],
    });
    expect(r.spans.map((s) => s.label)).toEqual([active.name]);
  });
});

describe.each(SLUGS)("in review and task times on %s", (slug) => {
  const model = processModelOf(slug);
  const { type, states } = pick(model, ["Proposed", "InProgress", "Completed"]);
  const [proposed, active, done] = states as [StateInfo, StateInfo, StateInfo];
  const axis = axisFor();
  const now = new Date(2026, 10, 18, 12);
  const base = { type, state: active.name, model, days: axis.days, now };
  const history = [up(1, proposed.name, iso(9)), up(2, active.name, iso(11))];

  it("splits an InProgress span at the publication of a PR: the part after is dashed 'In review'", () => {
    const r = stateSpans({
      ...base,
      updates: history,
      reviewSince: new Date(2026, 10, 16, 10).getTime(),
    });
    const [, before, after] = r.spans;
    expect(r.spans).toHaveLength(3);
    expect(before).toMatchObject({ label: active.name });
    expect(before?.dashed).toBeUndefined();
    expect(after).toMatchObject({ label: "In review", dashed: true });
    expect(after?.from).toBeCloseTo(before!.to, 5);
  });

  it("makes the whole InProgress span 'In review' when the PR was published before it", () => {
    const r = stateSpans({
      ...base,
      updates: history,
      reviewSince: new Date(2026, 10, 10).getTime(),
    });
    expect(r.spans.map((s) => s.label)).toEqual([proposed.name, "In review"]);
  });

  it("leaves Proposed and Completed alone, and an InProgress span before the publication", () => {
    const later = new Date(2026, 10, 19).getTime();
    expect(
      stateSpans({ ...base, updates: history, reviewSince: later }).spans.map((s) => s.label),
    ).toEqual([proposed.name, active.name]);
    const closed = stateSpans({
      ...base,
      state: done.name,
      updates: [...history, up(3, done.name, iso(13))],
      reviewSince: new Date(2026, 10, 10).getTime(),
    });
    expect(closed.spans.map((s) => s.label)).toEqual([proposed.name, "In review"]);
    expect(closed.marks).toHaveLength(1);
  });

  it("reads when a task was activated and closed, by category", () => {
    const times = taskTimes(
      [up(1, proposed.name, iso(9)), up(2, active.name, iso(11)), up(3, done.name, iso(13))],
      type,
      model,
    );
    expect(times.activatedAt).toBe(new Date(iso(11)).getTime());
    expect(times.closedAt).toBe(new Date(iso(13)).getTime());
    expect(taskTimes([up(1, proposed.name, iso(9))], type, model)).toEqual({});
  });
});

describe("not started look (T053)", () => {
  const state = (name: string, category: StateCategory, color?: string): StateInfo => ({
    name,
    category,
    ...(color ? { color } : {}),
  });
  const modelOf = (...states: StateInfo[]): ProcessModel => ({
    types: [
      { name: "Thing", disabled: false, states },
      { name: "Other", disabled: false, states: [state("A", "Proposed", "aaaaaa")] },
    ],
    bugTypes: [],
    hiddenTypes: [],
  });
  const axis = axisFor();
  const look = (model: ProcessModel, names: string[], type = "Thing") =>
    stateSpans({
      type,
      state: names.at(-1)!,
      model,
      days: axis.days,
      now: new Date(2026, 10, 18, 12),
      updates: names.map((n, i) => up(i + 1, n, iso(9 + i))),
    }).spans.map((s) => [s.label, s.notStarted, s.colour]);

  it("light for the first Proposed state, strong for a later one of the same color", () => {
    const m = modelOf(
      state("A", "Proposed", "AAAAAA"),
      state("B", "Proposed", "aaaaaa"),
      state("C", "Proposed", "bbbbbb"),
      state("D", "InProgress", "cccccc"),
    );
    expect(look(m, ["A", "B", "C", "D"])).toEqual([
      ["A", "light", "#AAAAAA"],
      ["B", "strong", "#aaaaaa"],
      ["C", "light", "#bbbbbb"],
      ["D", undefined, "#cccccc"],
    ]);
  });

  it("strong is by type: the same color in another type does not count", () => {
    const m = modelOf(state("A", "Proposed", "aaaaaa"));
    expect(look(m, ["A"], "Other")[0]?.[1]).toBe("light");
  });

  it("custom when the state is overridden", () => {
    const m = modelOf(state("A", "Proposed", "aaaaaa"), {
      ...state("B", "Proposed", "#123456"),
      overridden: true,
    });
    expect(look(m, ["A", "B"])).toEqual([
      ["A", "light", "#aaaaaa"],
      ["B", "custom", "#123456"],
    ]);
  });

  it("an overridden earlier state does not make a later one strong, in either direction", () => {
    const m = modelOf(
      { ...state("A", "Proposed", "#aaaaaa"), overridden: true },
      state("B", "Proposed", "aaaaaa"),
    );
    expect(look(m, ["A", "B"])).toEqual([
      ["A", "custom", "#aaaaaa"],
      ["B", "light", "#aaaaaa"],
    ]);
  });

  it("a Proposed state without color is light and has no colour", () => {
    const m = modelOf(state("A", "Proposed"), state("B", "Proposed"));
    expect(look(m, ["A", "B"])).toEqual([
      ["A", "light", undefined],
      ["B", "light", undefined],
    ]);
  });

  it("normalizes the colours with # (also In review)", () => {
    const m = modelOf(state("A", "Proposed", "aaaaaa"), state("P", "InProgress", "ff0000"));
    const spans = stateSpans({
      type: "Thing",
      state: "P",
      model: m,
      days: axis.days,
      now: new Date(2026, 10, 18, 12),
      updates: [up(1, "A", iso(9)), up(2, "P", iso(10))],
      reviewSince: new Date(2026, 10, 12, 10).getTime(),
    }).spans;
    expect(spans.map((s) => s.colour)).toEqual(["#aaaaaa", "#ff0000", "#ff0000"]);
    expect(spans.at(-1)?.label).toBe("In review");
  });
});

describe("taskNotStartedLook (T053)", () => {
  const model: ProcessModel = {
    types: [
      {
        name: "T",
        disabled: false,
        states: [
          { name: "A", category: "Proposed", color: "aaaaaa" },
          { name: "B", category: "Proposed", color: "aaaaaa" },
          { name: "C", category: "InProgress", color: "cccccc" },
        ],
      },
      { name: "Empty", disabled: false, states: [{ name: "X", category: "Completed" }] },
    ],
    bugTypes: [],
    hiddenTypes: [],
  };
  it("uses the task's Proposed state, else the first Proposed state of the type", () => {
    expect(taskNotStartedLook(model, "T", "B")).toEqual({
      notStarted: "strong",
      colour: "#aaaaaa",
    });
    expect(taskNotStartedLook(model, "T", "C")).toEqual({ notStarted: "light", colour: "#aaaaaa" });
    expect(taskNotStartedLook(model, "Empty", "X")).toEqual({ notStarted: "light" });
    expect(taskNotStartedLook(model, "Nope", "X")).toEqual({ notStarted: "light" });
  });
});

describe("resolvedCountsAsDone in the task times, on the four processes", () => {
  it.each(SLUGS)("%s: a Resolved state closes a task only when the option is on", (slug) => {
    const model = processModelOf(slug);
    const found = model.types.find((t) => t.states.some((s) => s.category === "Resolved"));
    if (!found) return; // Basic has no Resolved state: nothing to count as done
    const resolved = found.states.find((s) => s.category === "Resolved")!;
    const updates = [up(1, resolved.name, iso(13))];
    expect(taskTimes(updates, found.name, model).closedAt).toBeUndefined();
    expect(taskTimes(updates, found.name, model, { resolvedCountsAsDone: true }).closedAt).toBe(
      new Date(iso(13)).getTime(),
    );
  });
});
