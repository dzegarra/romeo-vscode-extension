import { describe, expect, it } from "vitest";
import { MemoryFs } from "../core/freshness/testing/memoryFs";
import { SharedRecords } from "../core/freshness";
import { HOUR_MS, MINUTE_MS } from "../core/usage/totals";
import type { RequestRecord } from "../azdo/requestLog";
import { UsageTotalsStore } from "./usageTotals";

const T0 = 1_700_000_000_000 - (1_700_000_000_000 % HOUR_MS);
const DIR = "/g/usage";

const req = (time: number, over: Partial<RequestRecord> = {}): RequestRecord => ({
  time,
  method: "GET",
  url: "/o/_apis/x",
  status: 200,
  durationMs: 1,
  feature: "sprint",
  rateLimit: {},
  fromCache: false,
  cost: 1,
  ...over,
});

function window(fs: MemoryFs, id: string, clock: { t: number }, org = "Org") {
  const records = new SharedRecords(fs, "/g/shared-fetch", id);
  const store = new UsageTotalsStore({
    files: {
      writeJson: (p, v) => records.writeJson(p, v),
      readFile: (p) => fs.readFile(p),
      listFiles: (p) => fs.listFiles(p),
      rm: (p) => fs.rm(p),
    },
    dir: DIR,
    window: id,
    now: () => clock.t,
    orgOf: () => org,
  });
  return store;
}

describe("UsageTotalsStore", () => {
  it("adds up two windows of one organization, this one from memory", async () => {
    const clock = { t: T0 };
    const fs = new MemoryFs(() => clock.t);
    const a = window(fs, "wa", clock);
    const b = window(fs, "wb", clock);
    a.note(req(T0, { cost: 2 }));
    b.note(req(T0 + 1000, { cost: 3, status: 500 }));
    b.note(req(T0 + 2000, { fromCache: true, cost: undefined }));
    await a.flush();
    await b.flush();
    // a's file has gone to disk; a sees b's file and its own memory
    a.note(req(T0 + 3000, { cost: 1 })); // not written yet: only memory
    const s = await a.read("org");
    expect(s.windows).toBe(2);
    expect(s.shared).toBe(true);
    expect(s.minutes[String(T0)]!.sprint).toEqual({ sent: 3, failed: 1, saved: 1, cost: 6 });
    expect(s.hours[String(T0)]!.sprint!.sent).toBe(3);
  });

  it("writes at most once a minute", async () => {
    const clock = { t: T0 };
    const fs = new MemoryFs(() => clock.t);
    const a = window(fs, "wa", clock);
    a.note(req(T0));
    await a.tick();
    const path = `${DIR}/org/wa.json`;
    await Promise.resolve();
    const first = fs.files.get(path);
    expect(first).toBeDefined();
    a.note(req(T0 + 1000));
    clock.t += 30_000;
    await a.tick();
    expect(fs.files.get(path)).toBe(first);
    clock.t += 31_000;
    await a.tick();
    expect(fs.files.get(path)).not.toBe(first);
  });

  it("removes files untouched for 7 days and clears everything on request", async () => {
    const clock = { t: T0 };
    const fs = new MemoryFs(() => clock.t);
    const old = window(fs, "wold", clock);
    old.note(req(T0));
    await old.flush();
    clock.t += 7 * 24 * HOUR_MS + MINUTE_MS;
    const a = window(fs, "wa", clock);
    a.note(req(clock.t));
    await a.flush();
    expect(fs.files.has(`${DIR}/org/wold.json`)).toBe(false);
    expect(fs.files.has(`${DIR}/org/wa.json`)).toBe(true);
    await a.clear();
    expect([...fs.files.keys()].filter((k) => k.startsWith(DIR))).toEqual([]);
    expect((await a.read("org")).windows).toBe(0);
  });

  it("falls back to this window and says so when the folder is unusable", async () => {
    const clock = { t: T0 };
    const fs = new MemoryFs(() => clock.t);
    const a = window(fs, "wa", clock);
    fs.failNext("mkdirp");
    a.note(req(T0));
    await a.flush();
    expect(a.shared).toBe(false);
    const s = await a.read("org");
    expect(s.shared).toBe(false);
    expect(s.windows).toBe(1);
    expect(s.minutes[String(T0)]!.sprint!.sent).toBe(1);
    // a later write works again
    clock.t += MINUTE_MS + 1;
    await a.tick();
    expect(a.shared).toBe(true);
  });

  it("keeps organizations apart and ignores requests without a connection", async () => {
    const clock = { t: T0 };
    const fs = new MemoryFs(() => clock.t);
    const a = window(fs, "wa", clock, "OrgA");
    const none = new UsageTotalsStore({
      files: {
        writeJson: async () => {},
        readFile: (p) => fs.readFile(p),
        listFiles: (p) => fs.listFiles(p),
        rm: (p) => fs.rm(p),
      },
      dir: DIR,
      window: "wn",
      now: () => clock.t,
      orgOf: () => undefined,
    });
    none.note(req(T0));
    a.note(req(T0));
    await a.flush();
    expect((await a.read("OrgB")).windows).toBe(0);
    expect((await none.read("orga")).windows).toBe(1); // file of window "wa"
  });

  it("holds no title, name or token", async () => {
    const clock = { t: T0 };
    const fs = new MemoryFs(() => clock.t);
    const a = window(fs, "wa", clock);
    a.note(req(T0, { url: "/o/_apis/wit/workitems/42?secret", note: "a title" }));
    await a.flush();
    const text = fs.files.get(`${DIR}/org/wa.json`)!;
    expect(text).not.toContain("secret");
    expect(text).not.toContain("a title");
  });
});
