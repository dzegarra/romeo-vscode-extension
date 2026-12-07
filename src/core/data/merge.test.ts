import { describe, expect, it } from "vitest";
import { mergeAnswer, type Answer } from "./merge";
import type { WorkItemRow } from "./types";

const base = { key: "o:1", project: "P" };
const held: WorkItemRow = {
  key: "o:1",
  id: 1,
  project: "P",
  rev: 3,
  fields: { a: 1, b: 2 },
  fieldsRead: { a: 10, b: 10 },
};
const ans = (p: Partial<Answer>): Answer => ({
  id: 1,
  rev: 3,
  fields: {},
  readAt: 20,
  fieldsAsked: [],
  ...p,
});

describe("mergeAnswer (036/FR-002)", () => {
  it("creates a row when none is held", () => {
    const r = mergeAnswer(undefined, ans({ fields: { a: 1 }, fieldsAsked: ["a"] }), base);
    expect(r.changed).toBe(true);
    expect(r.row.fieldsRead).toEqual({ a: 20 });
  });

  it("ignores a lower rev", () => {
    const r = mergeAnswer(held, ans({ rev: 2, fields: { a: 9 }, fieldsAsked: ["a"] }), base);
    expect(r).toEqual({ row: held, changed: false });
  });

  it("same rev merges fields and fieldsRead", () => {
    const r = mergeAnswer(held, ans({ fields: { c: 3 }, fieldsAsked: ["c"] }), base);
    expect(r.row.fields).toEqual({ a: 1, b: 2, c: 3 });
    expect(r.row.fieldsRead).toEqual({ a: 10, b: 10, c: 20 });
    expect(r.changed).toBe(true);
  });

  it("same rev, same answer: unchanged", () => {
    const r = mergeAnswer(held, ans({ fields: { a: 1 }, fieldsAsked: [] }), base);
    expect(r.changed).toBe(false);
  });

  it("same rev takes relations (link-only write keeps rev)", () => {
    const rel = [{ rel: "System.LinkTypes.Related", url: "x/_apis/wit/workItems/2" }];
    const r = mergeAnswer(held, ans({ relations: rel }), base);
    expect(r.row.relations).toEqual(rel);
    expect(r.row.relationsAt).toBe(20);
    expect(r.changed).toBe(true);
  });

  it("higher rev replaces fields and keeps only reads of fields in the answer", () => {
    const r = mergeAnswer(held, ans({ rev: 4, fields: { a: 5 }, fieldsAsked: ["a"] }), base);
    expect(r.row.fields).toEqual({ a: 5 });
    expect(r.row.fieldsRead).toEqual({ a: 20 });
    expect(r.row.rev).toBe(4);
  });

  it("higher rev keeps the read time of a field present but not asked", () => {
    const r = mergeAnswer(held, ans({ rev: 4, fields: { a: 1, b: 2 }, fieldsAsked: ["a"] }), base);
    expect(r.row.fieldsRead).toEqual({ a: 20, b: 10 });
  });

  it("higher rev without relations drops the held relations and relationsAt", () => {
    const withRel: WorkItemRow = {
      ...held,
      relations: [{ rel: "System.LinkTypes.Hierarchy-Forward", url: "u" }],
      relationsAt: 10,
    };
    const r = mergeAnswer(withRel, ans({ rev: 4, fields: { a: 1 }, fieldsAsked: ["a"] }), base);
    expect(r.row.relations).toBeUndefined();
    expect(r.row.relationsAt).toBeUndefined();
  });
});
