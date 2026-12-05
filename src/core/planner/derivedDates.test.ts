import { describe, expect, it } from "vitest";
import { parseRelations } from "../links/parseRelations";
import { dateFieldProblems, dateFieldsOf, datesEnabled, type TypeFieldTypes } from "./dateFields";
import { dayStamp, nearestDay, parseDay } from "./dates";
import {
  dateWrites,
  derivedDates,
  missingChildren,
  type DerivedContext,
  type DerivedItem,
} from "./derivedDates";
import { buildPlannerModel } from "./model";
import { plannerFixture } from "./plannerFixture";

const d = (iso: string): number => parseDay(iso) as number;
const SLUGS = ["basic", "agile", "scrum", "cmmi"] as const;
const setting = { start: "Custom.Start", target: "Custom.Target" };

function contextOf(slug: (typeof SLUGS)[number]) {
  const input = plannerFixture(slug, { kind: "node", path: input0(slug) });
  const model = buildPlannerModel(input);
  const children = new Map(
    input.items.map((w) => [w.id, parseRelations(w.relations).children] as const),
  );
  // The recorded set misses some children (Feature 271 names #230): the test reads the ones it has.
  const read = new Set(input.items.map((w) => w.id));
  const items = new Map<number, DerivedItem>(
    model.items.map((i) => [
      i.id,
      {
        id: i.id,
        type: i.type,
        level: i.level,
        ...(i.parentId === undefined ? {} : { parentId: i.parentId }),
        ...(i.from === undefined || i.to === undefined ? {} : { from: i.from, to: i.to }),
        childIds: (children.get(i.id) ?? []).filter((id) => read.has(id)),
      },
    ]),
  );
  // Items on no planner level (Tasks) are read too, as the host does.
  for (const w of input.items) {
    if (!items.has(w.id)) {
      items.set(w.id, { id: w.id, type: String(w.fields["System.WorkItemType"]) });
    }
  }
  const typeFields: TypeFieldTypes = new Map(
    [...new Set(model.items.map((i) => i.type))].map((t) => [
      t,
      new Map([
        [setting.start, "dateTime"],
        [setting.target, "dateTime"],
      ]),
    ]),
  );
  const ctx: DerivedContext = { items, range: model.range, setting, typeFields };
  return { model, ctx };
}
// The release node is the project root (first segment of any item's path).
const input0 = (slug: string): string =>
  ({
    basic: "My basic project",
    agile: "My Agile Project",
    scrum: "My Scrum project",
    cmmi: "My CMMI project",
  })[slug] as string;

describe("derivedDates on the four processes", () => {
  for (const slug of SLUGS) {
    it(`${slug}: a card spans the sprint days of its requirements`, () => {
      const { model, ctx } = contextOf(slug);
      const cards = model.items.filter((i) => i.level === "card" && !i.outside);
      expect(cards.length).toBeGreaterThan(0);
      let spanned = 0;
      for (const card of cards) {
        const kids = model.items.filter(
          (i) => i.parentId === card.id && (i.level === "requirement" || i.level === "bug"),
        );
        const dated = kids.filter((k) => k.from !== undefined);
        const got = derivedDates(card.id, ctx);
        if ("leftAlone" in got) continue;
        spanned++;
        expect(got.start).toBe(Math.min(...dated.map((k) => k.from as number)));
        expect(got.target).toBe(Math.max(...dated.map((k) => (k.to as number) - 1)));
      }
      expect(spanned).toBeGreaterThan(0);
    });
  }

  it("scrum: Feature 271 spans Sprint 3 days, written as UTC midnight", () => {
    const { ctx } = contextOf("scrum");
    const got = derivedDates(271, ctx);
    expect(got).toEqual({ id: 271, start: d("2026-11-25"), target: d("2026-12-08"), old: {} });
    expect(dateWrites(got, { start: "S", target: "T" })).toEqual([
      { field: "S", value: "2026-11-25T00:00:00Z" },
      { field: "T", value: "2026-12-08T00:00:00Z" },
    ]);
  });

  it("an Epic spans its Features; one with nothing planned is skipped", () => {
    const { ctx } = contextOf("agile");
    const items = new Map(ctx.items);
    items.set(900, { id: 900, type: "Feature", level: "card", parentId: 10, childIds: [] });
    const epic = items.get(10) as DerivedItem;
    items.set(10, { ...epic, childIds: [...(epic.childIds ?? []), 900] });
    const got = derivedDates(10, { ...ctx, items });
    expect(got).not.toHaveProperty("leftAlone");
  });
});

describe("derivedDates left alone", () => {
  const { ctx } = contextOf("scrum");
  it("a child not read: childNotRead", () => {
    const items = new Map(ctx.items);
    items.set(271, { ...(items.get(271) as DerivedItem), childIds: [211, 215, 9999] });
    expect(derivedDates(271, { ...ctx, items })).toEqual({ id: 271, leftAlone: "childNotRead" });
    expect(missingChildren(271, { ...ctx, items })).toEqual([9999]);
    expect(missingChildren(271, ctx)).toEqual([]);
  });
  it("a requirement in a sprint outside the release: outsideRelease", () => {
    const range = { start: d("2026-12-01"), end: d("2026-12-31") };
    expect(derivedDates(271, { ...ctx, range })).toEqual({ id: 271, leftAlone: "outsideRelease" });
  });
  it("no requirement with a sprint: nothingPlanned", () => {
    const placed = new Map([
      [211, null],
      [215, null],
    ]);
    expect(derivedDates(271, { ...ctx, placed })).toEqual({ id: 271, leftAlone: "nothingPlanned" });
  });
  it("a moved requirement counts at its new place", () => {
    const placed = new Map([[211, { from: d("2027-01-04"), to: d("2027-01-18") }]]);
    const got = derivedDates(271, { ...ctx, placed });
    expect(got).toMatchObject({ target: d("2027-01-17") });
  });
  it("a type without the fields, or an empty setting: noField", () => {
    expect(derivedDates(271, { ...ctx, typeFields: new Map() })).toEqual({
      id: 271,
      leftAlone: "noField",
    });
    expect(derivedDates(271, { ...ctx, setting: {} })).toEqual({ id: 271, leftAlone: "noField" });
    expect(derivedDates(211, ctx)).toEqual({ id: 211, leftAlone: "noField" });
  });
});

describe("dates compare by UTC day", () => {
  const { ctx } = contextOf("scrum");
  it("an equal day writes nothing, a different one writes that field only", () => {
    const items = new Map(ctx.items);
    items.set(271, {
      ...(items.get(271) as DerivedItem),
      start: "2026-11-25T00:00:00Z",
      target: "2026-12-07T00:00:00Z",
    });
    const got = derivedDates(271, { ...ctx, items });
    expect(got).toMatchObject({ old: { start: nearestDay("2026-11-25T00:00:00Z") } });
    expect(dateWrites(got, { start: "S", target: "T" })).toEqual([
      { field: "T", value: dayStamp(d("2026-12-08")) },
    ]);
  });
});

describe("dateFields", () => {
  const fields: TypeFieldTypes = new Map([
    [
      "Thing",
      new Map([
        ["X.Start", "dateTime"],
        ["X.Name", "string"],
      ]),
    ],
  ]);
  it("applies only when the type lists the field as dateTime", () => {
    expect(dateFieldsOf(fields, "thing", { start: "x.start", target: "X.Start" })).toEqual({
      start: "x.start",
      target: "X.Start",
    });
    expect(dateFieldsOf(fields, "Thing", { start: "X.Start", target: "X.Name" })).toBeUndefined();
    expect(dateFieldsOf(fields, "Other", { start: "X.Start", target: "X.Start" })).toBeUndefined();
    expect(dateFieldProblems(fields, "Thing", { start: "X.Start", target: "X.Name" })).toEqual([
      "Thing has no X.Name",
    ]);
    expect(datesEnabled({})).toBe(false);
    expect(datesEnabled({ start: " " })).toBe(false);
    expect(datesEnabled({ target: "X.Start" })).toBe(true);
  });
});
