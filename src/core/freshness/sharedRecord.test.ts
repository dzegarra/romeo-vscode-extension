import { describe, expect, it } from "vitest";
import { isFresh, SHARED_RECORD_VERSION, SharedRecords } from "./sharedRecord";
import { MemoryFs } from "./testing/memoryFs";

const ROOT = "/storage/shared-fetch";
const T0 = Date.parse("2026-11-16T09:00:00Z");
const ANSWER = { ids: [1, 2], items: [{ id: 1, rev: 3 }] };

function setup() {
  const fs = new MemoryFs(() => T0);
  return { fs, records: new SharedRecords(fs, ROOT, "w1") };
}

const record = (over: Record<string, unknown> = {}) => ({
  org: "Contoso",
  project: "Fabrikam",
  kind: "fast",
  writtenAt: T0,
  asOf: "2026-11-16T08:59:58.123Z",
  answer: ANSWER,
  ...over,
});

describe("SharedRecords (006 FR-014)", () => {
  it("write then read returns the record", async () => {
    const { records } = setup();
    await records.write(record());
    expect(await records.read("Contoso", "Fabrikam", "fast")).toEqual({
      ...record(),
      version: SHARED_RECORD_VERSION,
      writer: "w1",
    });
  });

  it("organization and project names do not depend on case", async () => {
    const { records } = setup();
    await records.write(record());
    expect(await records.read("contoso", "FABRIKAM", "fast")).toBeDefined();
  });

  it("writes through a temp file and a rename: no temp file is left", async () => {
    const { fs, records } = setup();
    await records.write(record());
    const paths = [...fs.files.keys()];
    expect(paths).toEqual([records.path.record("Contoso", "Fabrikam", "fast")]);
  });

  it("a failed write leaves the old record and no temp file", async () => {
    const { fs, records } = setup();
    await records.write(record());
    fs.failNext("rename");
    await expect(
      records.write(record({ writtenAt: T0 + 1, answer: { ids: [] } })),
    ).rejects.toThrow();
    expect((await records.read("Contoso", "Fabrikam", "fast"))?.answer).toEqual(ANSWER);
    expect(fs.files.size).toBe(1);
  });

  it("a missing file is a miss", async () => {
    const { records } = setup();
    expect(await records.read("Contoso", "Fabrikam", "fast")).toBeUndefined();
  });

  it("a corrupt file is a miss", async () => {
    const { fs, records } = setup();
    fs.files.set(records.path.record("Contoso", "Fabrikam", "fast"), '{"version":1,"org":');
    expect(await records.read("Contoso", "Fabrikam", "fast")).toBeUndefined();
    fs.files.set(records.path.record("Contoso", "Fabrikam", "fast"), "[1,2]");
    expect(await records.read("Contoso", "Fabrikam", "fast")).toBeUndefined();
  });

  it("an older format version is a miss", async () => {
    const { fs, records } = setup();
    await records.write(record());
    const path = records.path.record("Contoso", "Fabrikam", "fast");
    const stored = JSON.parse(fs.files.get(path) ?? "") as Record<string, unknown>;
    fs.files.set(path, JSON.stringify({ ...stored, version: SHARED_RECORD_VERSION - 1 }));
    expect(await records.read("Contoso", "Fabrikam", "fast")).toBeUndefined();
  });

  it("an answer that fails the caller's check is a miss", async () => {
    const { records } = setup();
    await records.write(record());
    const hasItems = (a: unknown): a is { items: unknown[] } =>
      typeof a === "object" && a !== null && Array.isArray((a as { items?: unknown }).items);
    expect(await records.read("Contoso", "Fabrikam", "fast", hasItems)).toBeDefined();
    await records.write(record({ answer: { ids: [] } }));
    expect(await records.read("Contoso", "Fabrikam", "fast", hasItems)).toBeUndefined();
  });

  it("records of other organizations, projects and cycles are separate", async () => {
    const { records } = setup();
    await records.write(record());
    expect(await records.read("Contoso", "Other", "fast")).toBeUndefined();
    expect(await records.read("Other", "Fabrikam", "fast")).toBeUndefined();
    expect(await records.read("Contoso", "Fabrikam", "slow")).toBeUndefined();
    await records.write(record({ project: "Other", answer: { ids: [9] } }));
    expect((await records.read("Contoso", "Fabrikam", "fast"))?.answer).toEqual(ANSWER);
    expect((await records.read("Contoso", "Other", "fast"))?.answer).toEqual({ ids: [9] });
  });

  it("names that are not safe in a path stay inside their folder", () => {
    const { records } = setup();
    const p = records.path.record("..", "a/b", "fast");
    expect(p.startsWith(`${ROOT}/`)).toBe(true);
    expect(p.slice(ROOT.length).split("/")).not.toContain("..");
    expect(p).toBe(`${ROOT}/%2E%2E/p/a%2Fb/fast.json`);
  });

  it("clear removes every record, and keeps the folders (other windows watch them)", async () => {
    const { fs, records } = setup();
    await records.write(record());
    await records.writeThrottle("Contoso", T0 + 60_000);
    const folders = [...fs.dirs.keys()];
    await records.clear();
    expect(fs.files.size).toBe(0);
    expect([...fs.dirs.keys()]).toEqual(folders);
    expect(await records.read("Contoso", "Fabrikam", "fast")).toBeUndefined();
  });
});

describe("isFresh (006 FR-014)", () => {
  const I = 120_000;
  it("fresh means written less than one interval ago on the local clock", () => {
    expect(isFresh({ writtenAt: T0 }, I, T0)).toBe(true);
    expect(isFresh({ writtenAt: T0 }, I, T0 + I - 1)).toBe(true);
    expect(isFresh({ writtenAt: T0 }, I, T0 + I)).toBe(false);
  });
  it("a record from the future (the clock was set back) is not fresh", () => {
    expect(isFresh({ writtenAt: T0 + 1 }, I, T0)).toBe(false);
  });
});

describe("throttle record (006 FR-016)", () => {
  it("is per organization and holds the time until which it is paused", async () => {
    const { records } = setup();
    await records.writeThrottle("Contoso", T0 + 30_000);
    expect((await records.readThrottle("contoso", T0))?.until).toBe(T0 + 30_000);
    expect(await records.readThrottle("Other", T0)).toBeUndefined();
  });
  it("a pause that has passed is a miss", async () => {
    const { records } = setup();
    await records.writeThrottle("Contoso", T0 + 30_000);
    expect(await records.readThrottle("Contoso", T0 + 30_000)).toBeUndefined();
  });
});
