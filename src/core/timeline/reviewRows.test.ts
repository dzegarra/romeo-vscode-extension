import { describe, expect, it } from "vitest";
import { pullRequest } from "../sidebar/testing/facts";
import { buildAxis } from "./axis";
import { reviewedRows, waitingNote, waitingSpans } from "./reviewRows";
import { buildSections } from "./sections";
import type { ReviewedPr } from "./types";

// Local-time dates so the day labels do not depend on the machine's zone.
const at = (d: number, h = 10): number => new Date(2026, 10, d, h).getTime();
const iso = (d: number, h = 10): string => new Date(at(d, h)).toISOString();
const NOW = at(11, 12);
const axis = buildAxis({
  iterations: [{ id: "s", name: "S", start: "2026-11-02", finish: "2026-11-13" }],
  workingDays: [1, 2, 3, 4, 5],
  now: new Date(NOW),
})!;
const days = axis.days;
const pos = (ms: number) =>
  days.findIndex((d) => ms < d.endMs) + (ms - days.find((d) => ms < d.endMs)!.startMs) / 86_400_000;

const reviewed = (over: Partial<ReviewedPr> & { id: number }, pr = {}): ReviewedPr => ({
  pr: pullRequest({
    id: over.id,
    key: `r/${over.id}`,
    mine: false,
    author: "User 2 Surname",
    ...pr,
  }),
  vote: 10,
  ...over,
});
const rows = (list: ReviewedPr[]) => reviewedRows({ reviewed: list, days, now: NOW });

describe("reviewedRows", () => {
  it("spans publication to vote, a vote mark, a thin line to now", () => {
    const [row] = rows([reviewed({ id: 1, votedAt: iso(4) }, { publishedAt: iso(3) })]);
    expect(row).toMatchObject({ id: "vr/1", kind: "review", faded: true, expandable: false });
    expect(row?.action).toBeUndefined();
    expect(row?.note).toBeUndefined();
    expect(row?.label.meta).toBe("User");
    expect(row?.spans).toHaveLength(2);
    expect(row?.spans[0]).toMatchObject({ label: "Waited for your review" });
    expect(row?.spans[1]).toMatchObject({ afterVote: true });
    expect(row?.spans[0]!.from).toBeCloseTo(pos(at(3)), 5);
    expect(row?.spans[0]!.to).toBeCloseTo(pos(at(4)), 5);
    expect(row?.spans[1]!.to).toBeCloseTo(pos(NOW), 5);
    expect(row?.marks).toMatchObject([{ kind: "vote", tone: "ok" }]);
    expect(row?.marks[0]!.at).toBeCloseTo(pos(at(4)), 5);
  });

  it("tones the vote mark and closes with the merged or abandoned note", () => {
    const [merged, abandoned] = rows([
      reviewed(
        { id: 1, vote: -5, votedAt: iso(3) },
        { publishedAt: iso(2), status: "completed", closedAt: iso(5) },
      ),
      reviewed(
        { id: 2, vote: -10, votedAt: iso(4) },
        { publishedAt: iso(2), status: "abandoned", closedAt: iso(6) },
      ),
    ]);
    expect(merged?.marks[0]?.tone).toBe("warn");
    expect(merged?.note).toEqual({ text: "✓ merged Thu 5", tone: "closed" });
    expect(merged?.label.ref).toMatchObject({ prState: "merged" });
    expect(merged?.spans[1]!.to).toBeCloseTo(pos(at(5)), 5);
    expect(abandoned?.marks[0]?.tone).toBe("bad");
    expect(abandoned?.note).toEqual({ text: "abandoned Fri 6", tone: "closed" });
  });

  it("without the vote moment draws publication to now and no vote mark", () => {
    const [row] = rows([reviewed({ id: 1 }, { publishedAt: iso(9) })]);
    expect(row?.marks).toEqual([]);
    expect(row?.spans).toHaveLength(1);
    expect(row?.spans[0]).toMatchObject({ approximate: true });
    expect(row?.spans[0]!.to).toBeCloseTo(pos(NOW), 5);
  });

  it("leaves out votes before the axis, own PRs and no vote; orders by vote", () => {
    const out = rows([
      reviewed({ id: 1, votedAt: iso(9) }, { publishedAt: iso(8) }),
      reviewed({ id: 2, votedAt: new Date(2026, 9, 20).toISOString() }, { publishedAt: iso(1) }),
      reviewed({ id: 3, votedAt: iso(5) }, { mine: true, publishedAt: iso(4) }),
      reviewed({ id: 4, vote: 0, votedAt: iso(5) }, { publishedAt: iso(4) }),
      reviewed({ id: 5, votedAt: iso(5) }, { publishedAt: iso(4) }),
    ]);
    expect(out.map((r) => r.id)).toEqual(["vr/5", "vr/1"]);
  });

  it("without a vote moment, drops a PR closed before the axis", () => {
    expect(
      rows([
        reviewed(
          { id: 1 },
          {
            publishedAt: iso(1),
            status: "completed",
            closedAt: new Date(2026, 9, 25).toISOString(),
          },
        ),
      ]),
    ).toEqual([]);
  });
});

describe("waitingNote", () => {
  const rules = {
    overdueAfterDays: 2,
    workingDays: ["monday", "tuesday", "wednesday", "thursday", "friday"],
  };
  const fact = (publishedAt: string, required = true) => ({
    publishedAt,
    required,
    pr: pullRequest({ mine: false, ci: "succeeded" }),
  });
  it("says the due moment and time left, or how overdue", () => {
    const fresh = waitingNote(fact(iso(11, 9)), NOW, rules);
    expect(fresh?.tone).toBe("fresh");
    expect(fresh?.text).toMatch(/^due \S+ \d\d:\d\d · .+ left$/);
    const overdue = waitingNote(fact(iso(5, 9)), NOW, rules);
    expect(overdue).toMatchObject({ tone: "overdue" });
    expect(overdue?.text).toMatch(/^overdue \d+ (min|h|d)/);
  });
  it("has no note for an optional review or without a clock", () => {
    expect(waitingNote(fact(iso(9), false), NOW, rules)).toBeUndefined();
    expect(waitingNote(fact(iso(9)), NOW, { ...rules, overdueAfterDays: 0 })).toBeUndefined();
  });
  it("is soon near the limit", () => {
    expect(waitingNote(fact(iso(9, 15)), NOW, rules)?.tone).toBe("soon");
  });
});

describe("buildSections reviewed group", () => {
  const row = (id: string) => ({ id }) as never;
  it("adds REVIEWED BY YOU folded, hidden when empty, a PR once", () => {
    const none = buildSections([], {}, [], true, undefined);
    expect(none.map((s) => s.id)).toEqual(["inProgress", "done"]);
    expect(buildSections([], {}, [], true, []).map((s) => s.id)).not.toContain("reviewed");
    const s = buildSections([], {}, [row("rk/1")], true, [row("vk/1"), row("vk/2")]);
    expect(s.map((x) => x.id)).toEqual(["inProgress", "waiting", "reviewed", "done"]);
    expect(s[2]).toMatchObject({
      title: "REVIEWED BY YOU",
      summary: "1 reviewed",
      folded: true,
    });
    expect(s[2]?.rows.map((r) => r.id)).toEqual(["vk/2"]);
    expect(
      buildSections([], { reviewed: false }, [], true, [row("vk/2")]).find(
        (x) => x.id === "reviewed",
      )?.folded,
    ).toBe(false);
  });
});

describe("waitingSpans (FR-021)", () => {
  const rules = {
    overdueAfterDays: 2,
    workingDays: ["monday", "tuesday", "wednesday", "thursday", "friday"],
  };
  const spans = (publishedAt: string, required = true, r = rules) =>
    waitingSpans({ publishedAt, required }, days, NOW, r);
  it("fresh: a wait bar to now, then a dashed wait forecast to the due moment", () => {
    const [bar, forecast, more] = spans(iso(11, 9));
    expect(more).toBeUndefined();
    expect(bar).toMatchObject({ waiting: true, kind: "phase" });
    expect(bar?.waitTone).toBeUndefined();
    expect(bar?.dashed).toBeUndefined();
    expect(bar?.from).toBeCloseTo(pos(at(11, 9)), 5);
    expect(bar?.to).toBeCloseTo(pos(NOW), 5);
    expect(forecast).toMatchObject({ waiting: true, dashed: true });
    expect(forecast?.from).toBeCloseTo(pos(NOW), 5);
    expect(forecast!.to).toBeGreaterThan(forecast!.from);
  });
  it("due soon: the waited part is dueSoon, up to now (before the due moment)", () => {
    const [bar, forecast] = spans(iso(9, 15));
    expect(bar).toMatchObject({ waiting: true, waitTone: "dueSoon" });
    expect(bar?.to).toBeCloseTo(pos(NOW), 5);
    expect(forecast).toMatchObject({ dashed: true });
  });
  it("overdue: wait to the due moment, overdue from due to now, no forecast", () => {
    const [bar, over, more] = spans(iso(5, 9));
    expect(more).toBeUndefined();
    expect(bar?.waitTone).toBeUndefined();
    expect(bar?.to).toBeLessThan(pos(NOW));
    expect(over).toMatchObject({ waiting: true, waitTone: "overdue" });
    expect(over?.from).toBeCloseTo(bar!.to, 5);
    expect(over?.to).toBeCloseTo(pos(NOW), 5);
  });
  it("without a clock (optional or 0 days): one wait bar to now", () => {
    expect(spans(iso(9), false)).toHaveLength(1);
    expect(spans(iso(9), true, { ...rules, overdueAfterDays: 0 })).toHaveLength(1);
  });
});
