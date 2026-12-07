import type { ViewMeasureRow } from "../views/viewMeasures";
import { isFailure, type FeatureTotals, type RequestRecord } from "./requestLog";

// "Show Azure DevOps usage" (006 story 3, FR-012): a Markdown report built from the request records
// only. It names features, paths and statuses, never a token, a work item title or a person
// (SC-003); the organization's name is the only data of the user's.

const MINUTE_MS = 60_000;
const WINDOW_MINUTES = 60;
const RECENT_MINUTES = 15;
const MAX_FAILURES = 20;

export interface UsageInput {
  org?: string;
  now: number;
  startedAt: number;
  records: readonly RequestRecord[];
  sinceStart: ReadonlyMap<string, FeatureTotals>;
  /** Formats an epoch time as the user's clock time. */
  clock: (ms: number) => string;
  /** The disk cache (006/FR-005), when it could be read. */
  /** Per-view measures (037 FR-001), when "measure views" is on and something was counted. */
  views?: readonly ViewMeasureRow[];
  disk?: { entries: number; bytes: number; maxBytes: number };
}

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const rate = (n: number) => n.toFixed(1);

/** "42% (21 of 50 requests needed)", or undefined when nothing was needed. */
function cacheShare(fromCache: number, requests: number): string | undefined {
  const needed = fromCache + requests;
  return needed
    ? `${Math.round((fromCache / needed) * 100)}% (${fromCache} of ${needed} requests needed)`
    : undefined;
}

function featureTable(input: UsageInput, lastHour: readonly RequestRecord[]): string[] {
  const hour = new Map<string, FeatureTotals>();
  for (const r of lastHour) {
    const t = hour.get(r.feature) ?? { requests: 0, errors: 0, fromCache: 0, cost: 0 };
    if (r.fromCache) t.fromCache++;
    else {
      t.requests++;
      if (isFailure(r)) t.errors++;
      t.cost += r.cost ?? 0;
    }
    hour.set(r.feature, t);
  }
  const features = [...new Set([...input.sinceStart.keys(), ...hour.keys()])];
  const zero: FeatureTotals = { requests: 0, errors: 0, fromCache: 0, cost: 0 };
  const rows = features
    .map((f) => ({ f, h: hour.get(f) ?? zero, t: input.sinceStart.get(f) ?? zero }))
    .sort(
      (a, b) =>
        b.h.requests - a.h.requests || b.t.requests - a.t.requests || a.f.localeCompare(b.f),
    );
  const lines = ["## Requests per feature", ""];
  if (rows.length === 0) return [...lines, "No requests yet.", ""];
  lines.push(
    "| Asked by | Sent (60 min) | Failed (60 min) | Saved by cache (60 min) | Sent (session) | Failed (session) | Saved by cache (session) | Cost (TSTU, session) |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
  );
  for (const { f, h, t } of rows)
    lines.push(
      `| ${f} | ${h.requests} | ${h.errors} | ${h.fromCache} | ${t.requests} | ${t.errors} | ${t.fromCache} | ${rate(t.cost)} |`,
    );
  const total = (pick: (x: FeatureTotals) => number, of: "h" | "t") =>
    sum(rows.map((r) => pick(r[of])));
  lines.push(
    `| **Total** | **${total((x) => x.requests, "h")}** | **${total((x) => x.errors, "h")}** | **${total((x) => x.fromCache, "h")}** | **${total((x) => x.requests, "t")}** | **${total((x) => x.errors, "t")}** | **${total((x) => x.fromCache, "t")}** | **${rate(total((x) => x.cost, "t"))}** |`,
    "",
    `- Saved by the cache, last 60 minutes: ${
      cacheShare(
        total((x) => x.fromCache, "h"),
        total((x) => x.requests, "h"),
      ) ?? "none yet"
    }`,
    `- Saved by the cache, this session: ${
      cacheShare(
        total((x) => x.fromCache, "t"),
        total((x) => x.requests, "t"),
      ) ?? "none yet"
    }`,
    "",
  );
  return lines;
}

function minutesSection(input: UsageInput, lastHour: readonly RequestRecord[]): string[] {
  const first = Math.floor(input.now / MINUTE_MS) * MINUTE_MS - (WINDOW_MINUTES - 1) * MINUTE_MS;
  const sent = Array.from({ length: WINDOW_MINUTES }, () => 0);
  const cached = Array.from({ length: WINDOW_MINUTES }, () => 0);
  for (const r of lastHour) {
    const i = Math.floor((r.time - first) / MINUTE_MS);
    if (i < 0 || i >= WINDOW_MINUTES) continue;
    if (r.fromCache) cached[i]!++;
    else sent[i]!++;
  }
  const busiest = Math.max(...sent);
  const lines = [
    "## Requests per minute",
    "",
    `- Average, last ${WINDOW_MINUTES} minutes: **${rate(sum(sent) / WINDOW_MINUTES)}** sent, ${rate(sum(cached) / WINDOW_MINUTES)} saved by cache`,
    `- Average, last ${RECENT_MINUTES} minutes: **${rate(sum(sent.slice(-RECENT_MINUTES)) / RECENT_MINUTES)}** sent`,
    busiest > 0
      ? `- Busiest minute: **${busiest}** at ${input.clock(first + sent.lastIndexOf(busiest) * MINUTE_MS)}`
      : "- Busiest minute: none in the last hour",
    "",
    `Last ${RECENT_MINUTES} minutes (the last row is the current minute):`,
    "",
    "| Minute | Sent | Saved by cache |",
    "| --- | ---: | ---: |",
  ];
  for (let i = WINDOW_MINUTES - RECENT_MINUTES; i < WINDOW_MINUTES; i++)
    lines.push(`| ${input.clock(first + i * MINUTE_MS)} | ${sent[i]} | ${cached[i]} |`);
  return [...lines, ""];
}

function failuresSection(input: UsageInput, lastHour: readonly RequestRecord[]): string[] {
  const failed = lastHour.filter((r) => !r.fromCache && isFailure(r)).slice(-MAX_FAILURES);
  const lines = ["## Failures (last 60 minutes)", ""];
  if (failed.length === 0) return [...lines, "None.", ""];
  lines.push(
    "| Time | Status | Method | Host | Path | Asked by |",
    "| --- | ---: | --- | --- | --- | --- |",
  );
  for (const r of failed)
    lines.push(
      `| ${input.clock(r.time)} | ${r.status === 0 ? "network" : r.status} | ${r.method} | ${r.host ?? ""} | \`${r.url}\` | ${r.feature} |`,
    );
  return [...lines, ""];
}

function throttlingSection(input: UsageInput, lastHour: readonly RequestRecord[]): string[] {
  const events = lastHour.filter(
    (r) =>
      !r.fromCache &&
      (r.status === 429 || r.rateLimit.retryAfter !== undefined || r.rateLimit.delay !== undefined),
  );
  const lines = ["## Throttling (last 60 minutes)", ""];
  if (events.length === 0) return [...lines, "Azure DevOps did not ask to slow down.", ""];
  lines.push(
    "| Time | Status | Retry-After | Delay | Remaining | Resource |",
    "| --- | ---: | ---: | ---: | ---: | --- |",
  );
  for (const r of events)
    lines.push(
      `| ${input.clock(r.time)} | ${r.status} | ${r.rateLimit.retryAfter ?? ""} | ${r.rateLimit.delay ?? ""} | ${r.rateLimit.remaining ?? ""} | ${r.rateLimit.resource ?? ""} |`,
    );
  return [...lines, ""];
}

const TOP_RENDERS = 5;

/** Names and numbers only (037 FR-016). */
function viewsSection(rows: readonly ViewMeasureRow[] | undefined): string[] {
  if (!rows || rows.length === 0) return [];
  const lines = [
    "## Views",
    "",
    "| View | Messages | Bytes | Largest | Build ms (avg / max) | Most re-rendered |",
    "| --- | ---: | ---: | ---: | ---: | --- |",
  ];
  for (const r of rows) {
    const top = Object.entries(r.renders)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, TOP_RENDERS)
      .map(([name, n]) => `${name} ${n}`)
      .join(", ");
    const build = r.builds ? `${r.buildAvgMs.toFixed(1)} / ${r.buildMaxMs.toFixed(1)}` : "";
    lines.push(`| ${r.view} | ${r.messages} | ${r.bytes} | ${r.largest} | ${build} | ${top} |`);
  }
  return [...lines, ""];
}

export function usageReport(input: UsageInput): string {
  const lastHour = input.records.filter((r) => r.time > input.now - WINDOW_MINUTES * MINUTE_MS);
  return [
    "# Azure DevOps usage",
    "",
    `${input.org ? `Organization **${input.org}**, ` : ""}since ${input.clock(input.startedAt)} (this window). Built from the request log: no token, no work item title, no query values.`,
    "",
    ...featureTable(input, lastHour),
    ...minutesSection(input, lastHour),
    ...failuresSection(input, lastHour),
    ...throttlingSection(input, lastHour),
    ...viewsSection(input.views),
    "## Disk cache",
    "",
    input.disk
      ? `${input.disk.entries} answers kept, ${(input.disk.bytes / 1048576).toFixed(1)} MB of ${(input.disk.maxBytes / 1048576).toFixed(0)} MB. Only answers that can no longer change are kept.`
      : "Not available.",
    "",
  ].join("\n");
}
