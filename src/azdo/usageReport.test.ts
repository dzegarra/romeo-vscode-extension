import { describe, expect, it } from "vitest";
import { RequestLog, type RequestRecord } from "./requestLog";
import { usageReport } from "./usageReport";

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
