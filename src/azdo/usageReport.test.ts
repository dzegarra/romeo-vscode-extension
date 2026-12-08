import { describe, expect, it } from "vitest";
import { RequestLog, type RequestRecord } from "./requestLog";
import { usageReport } from "./usageReport";
import type { UsageSnapshot } from "../store/usageTotals";

const NOW = Date.UTC(2026, 10, 15, 14, 30);
const clock = (ms: number) => new Date(ms).toISOString().slice(11, 16);
const rec = (over: Partial<RequestRecord>): RequestRecord => ({
  time: NOW - 60_000,
  method: "GET",
  url: "/example-org/_apis/wit/workitemsbatch",
  status: 200,
  durationMs: 40,
  feature: "sprint list",
  rateLimit: {},
  fromCache: false,
  ...over,
});

function report(records: RequestRecord[]) {
  const log = new RequestLog(5000, 3_600_000, () => NOW - 7_200_000);
  for (const r of records) log.add(r);
  return usageReport({
    org: "example-org",
    now: NOW,
    startedAt: log.startedAt,
    records: log.all(),
    sinceStart: log.sinceStart(),
    clock,
  });
}

describe("usage report (006 story 3)", () => {
  it("counts requests, failures and cache hits per feature, for the hour and the session", () => {
    const md = report([
      rec({ time: NOW - 3 * 3_600_000 }), // older than an hour: session only
      rec({}),
      rec({ status: 503 }),
      rec({ feature: "process model", fromCache: true, method: "", url: "" }),
      rec({ feature: "process model", cost: 2.5 }),
    ]);
    expect(md).toContain("| sprint list | 2 | 1 | 0 | 3 | 1 | 0 | 0.0 |");
    expect(md).toContain("| process model | 1 | 0 | 1 | 1 | 0 | 1 | 2.5 |");
    expect(md).toContain("Saved by the cache, last 60 minutes: 25% (1 of 4 requests needed)");
  });

  it("lists failures and throttling", () => {
    const md = report([
      rec({ status: 0, host: "dev.azure.com" }),
      rec({ status: 429, rateLimit: { retryAfter: "30", resource: "Core" } }),
    ]);
    expect(md).toMatch(
      /\| 14:29 \| network \| GET \| dev.azure.com \| `\/example-org\/_apis\/wit\/workitemsbatch` \| sprint list \|/,
    );
    expect(md).toContain("| 14:29 | 429 | 30 |  |  | Core |");
  });

  it("says when there is nothing yet", () => {
    const md = report([]);
    expect(md).toContain("No requests yet.");
    expect(md).toContain("Azure DevOps did not ask to slow down.");
  });

  it("contains no token and no title (SC-003): it only has what the records have", () => {
    const md = report([
      rec({ status: 500, url: "/example-org/_apis/wit/wiql?api-version&timePrecision" }),
    ]);
    expect(md).not.toMatch(/Bearer|Basic |eyJ/);
    expect(md).toContain("wiql?api-version&timePrecision");
  });
});

describe("usage report views section (037 FR-001, FR-016)", () => {
  const base = {
    now: NOW,
    startedAt: NOW - 60_000,
    records: [],
    sinceStart: new Map(),
    clock,
  };
  it("is left out without measures", () => {
    expect(usageReport(base)).not.toContain("## Views");
    expect(usageReport({ ...base, views: [] })).not.toContain("## Views");
  });
  it("lists numbers and component names per view", () => {
    const md = usageReport({
      ...base,
      views: [
        {
          view: "sidebar",
          messages: 3,
          bytes: 900,
          largest: 500,
          builds: 3,
          buildAvgMs: 2,
          buildMaxMs: 4.5,
          renders: { Card: 9, List: 2 },
        },
      ],
    });
    expect(md).toContain("## Views");
    expect(md).toContain("| sidebar | 3 | 900 | 500 | 2.0 / 4.5 | Card 9, List 2 |");
  });
});

describe("usage report: limit, ranges, not counted (037 story 4)", () => {
  const base = {
    org: "example-org",
    now: NOW,
    startedAt: NOW - 3_600_000,
    records: [],
    sinceStart: new Map(),
    clock,
  };
  const minute = NOW - (NOW % 60_000);
  const usage = (shared: boolean): UsageSnapshot => ({
    minutes: {
      [String(minute - 60_000)]: { "sprint list": { sent: 3, failed: 1, saved: 2, cost: 1.5 } },
    },
    hours: {
      [String(NOW - (NOW % 3_600_000))]: {
        "sprint list": { sent: 9, failed: 1, saved: 4, cost: 3 },
      },
    },
    costs: { [String(minute)]: 20, [String(minute - 3 * 86_400_000)]: 100 },
    windows: 2,
    shared,
  });

  it("shows the peaks, the current 5 minutes as a share of 200, and the windows counted", () => {
    const md = usageReport({ ...base, usage: usage(true) });
    expect(md).toContain("Highest 5 minutes today: **20.0 TSTU, 10.0% of 200**");
    expect(md).toContain("last 7 days: **100.0 TSTU, 50.0% of 200**");
    expect(md).toContain("Current 5 minutes: **20.0 TSTU, 10.0% of 200**");
    expect(md).toContain("whole minutes");
    expect(md).toContain("2 windows counted");
    expect(md).not.toContain("this window only");
  });

  it("says so when only this window is counted", () => {
    expect(usageReport({ ...base, usage: usage(false) })).toContain("This window only");
  });

  it("lists each range per feature with sent, failed, saved and cost", () => {
    const md = usageReport({ ...base, usage: usage(true) });
    for (const h of ["Last 5 minutes", "Last hour", "Today", "Last 7 days"])
      expect(md).toContain(`### ${h}`);
    expect(md).toContain("| sprint list | 3 | 1 | 2 | 1.5 |");
    expect(md).toContain("| sprint list | 9 | 1 | 4 | 3.0 |");
  });

  it("has a not-counted section, names no usage page, and works without a snapshot", () => {
    const md = usageReport({ ...base, usage: usage(true) });
    expect(md).toContain("## Not counted");
    expect(md).toContain("outside the extension");
    expect(md).not.toMatch(/_usage|usage page/i);
    const without = usageReport(base);
    expect(without).toContain("## Not counted");
    expect(without).not.toContain("## Limit");
  });
});
