import { describe, expect, it } from "vitest";
import { isUsable, mergeCopies, SAVED_FORMAT, toSave, type SavedCopy } from "./saved";
import type { WorkItemRow } from "./types";

const row = (id: number, rev: number, over: Partial<WorkItemRow> = {}): WorkItemRow => ({
  key: `o:${id}`,
  id,
  project: "P",
  rev,
  fields: { "System.Title": `t${id}r${rev}` },
  fieldsRead: { "System.Title": 100 },
  ...over,
});
const copy = (over: Partial<SavedCopy> = {}): SavedCopy => ({
  format: SAVED_FORMAT,
  savedAt: 1000,
  org: "o",
  project: "P",
  items: [],
  links: [],
  queries: [],
  ...over,
});

describe("isUsable", () => {
  const want = { org: "O", project: "p", now: 2000 };
  it("accepts a fresh copy of the same org and project, ignoring case", () => {
    expect(isUsable(copy(), want)).toBe(true);
  });
  it("rejects another format, another org or project, 7 days old, and junk", () => {
    expect(isUsable(copy({ format: 99 }), want)).toBe(false);
    expect(isUsable(copy({ org: "x" }), want)).toBe(false);
    expect(isUsable(copy({ project: "x" }), want)).toBe(false);
    expect(isUsable(copy(), { ...want, now: 1000 + 7 * 86_400_000 })).toBe(false);
    expect(isUsable(copy(), { ...want, now: 1000 + 7 * 86_400_000 - 1 })).toBe(true);
    expect(isUsable(null, want)).toBe(false);
    expect(isUsable({ format: SAVED_FORMAT }, want)).toBe(false);
  });
});

describe("toSave", () => {
  it("keeps the project's rows, their links and queries; drops extra properties", () => {
    const other = row(2, 1, { project: "Q" });
    const dirty = { ...row(1, 1), token: "secret", pending: true } as WorkItemRow;
    const c = toSave({
      org: "o",
      project: "p",
      now: 5,
      items: [dirty, other],
      links: [
        { key: "a", source: 1, target: 2, type: "Related" },
        { key: "b", source: 2, target: 1, type: "Related" },
      ],
      queries: [
        { key: "q1", project: "P", ids: [1], asOf: "t" },
        { key: "q2", project: "Q", ids: [2], asOf: "t" },
      ],
      asOf: "m",
    });
    expect(c.items.map((r) => r.id)).toEqual([1]);
    expect(JSON.stringify(c)).not.toContain("secret");
    expect(JSON.stringify(c)).not.toContain("pending");
    expect(c.links.map((l) => l.key)).toEqual(["a"]);
    expect(c.queries.map((q) => q.key)).toEqual(["q1"]);
    expect(c).toMatchObject({ format: SAVED_FORMAT, savedAt: 5, asOf: "m" });
    expect(c.linksAsOf).toBeUndefined();
  });
});

describe("mergeCopies", () => {
  it("returns mine without a copy on disk", () => {
    const mine = copy({ items: [row(1, 1)] });
    expect(mergeCopies(undefined, mine)).toBe(mine);
  });
  it("keeps another window's items and applies the rev rule row by row", () => {
    const disk = copy({ items: [row(1, 5), row(2, 1), row(3, 1)] });
    const mine = copy({ items: [row(1, 4), row(3, 2), row(4, 1)] });
    const m = mergeCopies(disk, mine);
    const by = Object.fromEntries(m.items.map((r) => [r.id, r.rev]));
    expect(by).toEqual({ 1: 5, 2: 1, 3: 2, 4: 1 });
  });
  it("at the same rev joins the fields and keeps the newest read of each", () => {
    const disk = copy({
      items: [row(1, 2, { fields: { a: 1 }, fieldsRead: { a: 300 } })],
    });
    const mine = copy({
      items: [row(1, 2, { fields: { b: 2 }, fieldsRead: { b: 50 } })],
    });
    const r = mergeCopies(disk, mine).items[0]!;
    expect(r.fields).toEqual({ a: 1, b: 2 });
    expect(r.fieldsRead).toEqual({ a: 300, b: 50 });
  });
  it("joins links, lets the newer query win and keeps the newer watermarks", () => {
    const disk = copy({
      links: [{ key: "a", source: 1, target: 2, type: "R" }],
      queries: [
        { key: "q1", project: "P", ids: [1], asOf: "2" },
        { key: "q2", project: "P", ids: [9], asOf: "5" },
      ],
      asOf: "9",
      linksAsOf: "1",
    });
    const mine = copy({
      links: [{ key: "b", source: 2, target: 3, type: "R" }],
      queries: [
        { key: "q1", project: "P", ids: [1, 2], asOf: "3" },
        { key: "q2", project: "P", ids: [], asOf: "4" },
      ],
      asOf: "7",
      linksAsOf: "2",
    });
    const m = mergeCopies(disk, mine);
    expect(m.links.map((l) => l.key).sort()).toEqual(["a", "b"]);
    expect(m.queries.find((q) => q.key === "q1")!.ids).toEqual([1, 2]);
    expect(m.queries.find((q) => q.key === "q2")!.ids).toEqual([9]);
    expect(m.asOf).toBe("9");
    expect(m.linksAsOf).toBe("2");
  });
});
