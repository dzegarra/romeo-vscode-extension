import { beforeEach, describe, expect, it } from "vitest";
import type { Gateway } from "../../azdo/gateway";
import { RequestLog, formatLogLine } from "../../azdo/requestLog";
import { DataLayer } from "./dataLayer";
import { Reader } from "./reader";

type Item = {
  id: number;
  rev: number;
  fields: Record<string, unknown>;
  url: string;
  relations?: [];
};

function setup(db: Record<number, Item>) {
  const bodies: { ids: number[]; fields?: string[]; $expand?: string }[] = [];
  const gateway = {
    json: async (req: { body: (typeof bodies)[number] }) => {
      bodies.push(req.body);
      await Promise.resolve();
      const { fields } = req.body;
      const pick = (i: Item): Item =>
        fields
          ? {
              ...i,
              fields: Object.fromEntries(
                Object.entries(i.fields).filter(([k]) => fields.includes(k)),
              ),
            }
          : i;
      return {
        value: req.body.ids
          .map((id) => db[id])
          .filter(Boolean)
          .map((i) => pick(i!)),
      };
    },
  } as unknown as Gateway;
  const log = new RequestLog();
  const layer = new DataLayer("o");
  return { bodies, log, layer, reader: new Reader(layer, gateway, log, () => 100) };
}

const item = (id: number, fields: Record<string, unknown>): Item => ({
  id,
  rev: 1,
  fields: { "System.TeamProject": "P", ...fields },
  url: "",
});
const saved = (log: RequestLog, f: string) => log.sinceStart().get(f)?.fromCache ?? 0;

describe("reader.want (036/FR-003, FR-005, FR-008)", () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup({
      1: item(1, { a: 1, b: 2 }),
      2: item(2, { a: 1 }),
      3: item(3, { a: 1 }),
    });
  });

  it("reads only the gaps", async () => {
    await s.reader.want([1, 2], ["a"], { feature: "f" });
    expect(s.bodies).toHaveLength(1);
    await s.reader.want([1, 2, 3], ["a"], { feature: "f" });
    expect(s.bodies[1]!.ids).toEqual([3]);
    await s.reader.want([1, 2], ["a", "b"], { feature: "f" });
    expect(s.bodies[2]!.ids).toEqual([1, 2]);
    expect(s.bodies[2]!.fields).toContain("b");
    expect(s.layer.collections.workItems.get("o:1")?.project).toBe("P");
  });

  it("counts a request saved when everything is held", async () => {
    await s.reader.want([1, 2], ["a"], { feature: "f" });
    expect(saved(s.log, "f")).toBe(0);
    await s.reader.want([1, 2], ["a"], { feature: "g" });
    expect(s.bodies).toHaveLength(1);
    expect(saved(s.log, "g")).toBe(1);
  });

  it("a saved request writes a cache line from memory with the ids count (037/FR-013)", async () => {
    await s.reader.want([1, 2], ["a"], { feature: "f" });
    const lines: string[] = [];
    s.log.setWriter((r) => lines.push(formatLogLine(r)));
    await s.reader.want([1, 2], ["a"], { feature: "g" });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/cache {2}g {2}2 ids {2}workitemsbatch {2}from memory$/);
  });

  it("shares a read in flight and counts the saved request", async () => {
    await Promise.all([
      s.reader.want([1, 2], ["a"], { feature: "f" }),
      s.reader.want([2, 1], ["a"], { feature: "g" }),
    ]);
    expect(s.bodies).toHaveLength(1);
    expect(saved(s.log, "f")).toBe(0);
    expect(saved(s.log, "g")).toBe(1);
  });

  it("collects asks of one window: 50 asks of one id each cost one request", async () => {
    await Promise.all(
      Array.from({ length: 50 }, () => s.reader.want([1], ["a"], { feature: "f" })),
    );
    expect(s.bodies).toHaveLength(1);
  });

  it("merges the ids and fields of one window into one request", async () => {
    await Promise.all([
      s.reader.want([1], ["a"], { feature: "f" }),
      s.reader.want([2, 3], ["b"], { feature: "f" }),
    ]);
    expect(s.bodies).toHaveLength(1);
    expect([...s.bodies[0]!.ids].sort((x, y) => x - y)).toEqual([1, 2, 3]);
  });

  it("removes a held id the batch left out", async () => {
    await s.reader.want([1, 2], ["a"], { feature: "f" });
    const s2 = setup({ 1: item(1, { a: 2 }) });
    s2.layer.collections.applyAnswers([
      { answer: { id: 2, rev: 1, fields: {}, readAt: 1, fieldsAsked: [] }, project: "P" },
    ]);
    await s2.reader.want([1, 2], ["a"], { feature: "f" });
    expect(s2.layer.collections.workItems.has("o:2")).toBe(false);
    expect(s2.layer.collections.workItems.has("o:1")).toBe(true);
  });

  it("with relations: expands, and an absent field is no gap afterwards", async () => {
    await s.reader.want([2], ["a", "b"], { relations: true, feature: "f" });
    expect(s.bodies[0]!.$expand).toBe("relations");
    expect(s.bodies[0]!.fields).toBeUndefined();
    const row = s.layer.collections.workItems.get("o:2")!;
    expect(Object.keys(row.fieldsRead)).toEqual(expect.arrayContaining(["a", "b"]));
    expect(row.relations).toEqual([]);
    await s.reader.want([2], ["a", "b"], { relations: true, feature: "f" });
    expect(s.bodies).toHaveLength(1);
  });
});
