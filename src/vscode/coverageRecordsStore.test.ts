import { describe, expect, it } from "vitest";
import { CoverageRecordsStore, type RecordsStorage } from "./coverageRecordsStore";

function storage(): RecordsStorage & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    get: <T>(key: string, def: T) => (data.has(key) ? (data.get(key) as T) : def),
    update: (key, value) => {
      data.set(key, value);
      return Promise.resolve();
    },
  };
}

describe("CoverageRecordsStore", () => {
  it("starts empty and keeps the records per scope", async () => {
    const store = new CoverageRecordsStore(storage());
    expect(store.records("o/p").results).toEqual([]);
    await store.observe("o/p", [{ pullRequestId: 1, runId: 10, percent: 80 }]);
    expect(store.records("o/p").results).toHaveLength(1);
    expect(store.records("o/other").results).toEqual([]);
  });

  it("writes only when something changed, and replaces a re-run", async () => {
    const s = storage();
    const store = new CoverageRecordsStore(s);
    const first = await store.observe("o/p", [{ pullRequestId: 1, runId: 10, percent: 80 }]);
    expect(first.changed).toBe(true);
    expect(first.records.best?.percent).toBe(80);
    const same = await store.observe("o/p", [{ pullRequestId: 1, runId: 10, percent: 80 }]);
    expect(same.changed).toBe(false);
    const rerun = await store.observe("o/p", [{ pullRequestId: 1, runId: 11, percent: 85 }]);
    expect(rerun.records.results).toEqual([{ pullRequestId: 1, runId: 11, percent: 85 }]);
    expect(rerun.records.best?.previous).toBe(80);
  });
});
