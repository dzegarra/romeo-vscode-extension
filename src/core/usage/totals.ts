// Usage totals (037 FR-009): counts, costs and feature names per minute (last 60) and per hour
// (last 168), kept by each window and added up across windows. Pure: no clock, no file system.
// Nothing here holds a title, a name or a token.

export const MINUTE_MS = 60_000;
export const HOUR_MS = 3_600_000;
export const MINUTES_KEPT = 60;
export const HOURS_KEPT = 168;
/** A window's file untouched for this long is removed (FR-011). */
export const FILE_MAX_AGE_MS = 7 * 24 * HOUR_MS;

export type Count = { sent: number; failed: number; saved: number; cost: number };
export type Buckets = Record<string, Record<string, Count>>;
export type UsageTotals = {
  version: 1;
  window: string;
  org: string;
  writtenAt: number;
  minutes: Buckets; // minute start (epoch ms) → feature → count, last 60
  hours: Buckets; // hour start → feature → count, last 168
  costs: Costs; // minute start → total cost, last 7 days, only minutes with a cost
};
export type Costs = Record<string, number>;

export const emptyCount = (): Count => ({ sent: 0, failed: 0, saved: 0, cost: 0 });

export const minuteStart = (t: number): number => Math.floor(t / MINUTE_MS) * MINUTE_MS;
export const hourStart = (t: number): number => Math.floor(t / HOUR_MS) * HOUR_MS;

export function emptyTotals(org: string, window: string, now: number): UsageTotals {
  return { version: 1, window, org, writtenAt: now, minutes: {}, hours: {}, costs: {} };
}

function add(into: Count, by: Partial<Count>): void {
  into.sent += by.sent ?? 0;
  into.failed += by.failed ?? 0;
  into.saved += by.saved ?? 0;
  into.cost += by.cost ?? 0;
}

function bucketCount(buckets: Buckets, start: number, feature: string): Count {
  const key = String(start);
  const bucket = (buckets[key] ??= {});
  return (bucket[feature] ??= emptyCount());
}

/** Adds one request (or one cache save) at time `at` to the minute and the hour it falls in. Mutates. */
export function record(totals: UsageTotals, at: number, feature: string, by: Partial<Count>): void {
  add(bucketCount(totals.minutes, minuteStart(at), feature), by);
  add(bucketCount(totals.hours, hourStart(at), feature), by);
  if ((by.cost ?? 0) > 0) {
    const key = String(minuteStart(at));
    totals.costs[key] = (totals.costs[key] ?? 0) + (by.cost ?? 0);
  }
}

function pruneBuckets(buckets: Buckets, oldest: number): Buckets {
  const out: Buckets = {};
  for (const [key, features] of Object.entries(buckets)) {
    if (Number(key) >= oldest) out[key] = features;
  }
  return out;
}

function pruneCosts(costs: Costs, oldest: number): Costs {
  const out: Costs = {};
  for (const [key, c] of Object.entries(costs)) if (Number(key) >= oldest) out[key] = c;
  return out;
}

/** Keeps the last 60 minutes, 168 hours and 7 days of costs (the current one included). A new object. */
export function prune(totals: UsageTotals, now: number): UsageTotals {
  return {
    ...totals,
    minutes: pruneBuckets(totals.minutes, minuteStart(now) - (MINUTES_KEPT - 1) * MINUTE_MS),
    hours: pruneBuckets(totals.hours, hourStart(now) - (HOURS_KEPT - 1) * HOUR_MS),
    costs: pruneCosts(totals.costs, minuteStart(now) - FILE_MAX_AGE_MS),
  };
}

/** A file whose last write is older than 7 days (a future time is not stale). */
export const isStale = (t: Pick<UsageTotals, "writtenAt">, now: number): boolean =>
  now - t.writtenAt > FILE_MAX_AGE_MS;

function mergeBuckets(lists: readonly Buckets[]): Buckets {
  const out: Buckets = {};
  for (const buckets of lists) {
    for (const [key, features] of Object.entries(buckets)) {
      for (const [feature, count] of Object.entries(features))
        add(bucketCount(out, Number(key), feature), count);
    }
  }
  return out;
}

/** Adds up the totals of several windows, bucket by bucket and feature by feature. */
export function mergeTotals(all: readonly Pick<UsageTotals, "minutes" | "hours" | "costs">[]): {
  minutes: Buckets;
  hours: Buckets;
  costs: Costs;
} {
  const costs: Costs = {};
  for (const t of all)
    for (const [key, c] of Object.entries(t.costs)) costs[key] = (costs[key] ?? 0) + c;
  return {
    costs,
    minutes: mergeBuckets(all.map((t) => t.minutes)),
    hours: mergeBuckets(all.map((t) => t.hours)),
  };
}

/** Per feature, the sum of the buckets whose start is in [from, to). */
export function sumRange(buckets: Buckets, from: number, to: number): Map<string, Count> {
  const out = new Map<string, Count>();
  for (const [key, features] of Object.entries(buckets)) {
    const start = Number(key);
    if (start < from || start >= to) continue;
    for (const [feature, count] of Object.entries(features)) {
      let c = out.get(feature);
      if (!c) out.set(feature, (c = emptyCount()));
      add(c, count);
    }
  }
  return out;
}

/** One count for all features. */
export function totalOf(counts: Iterable<Count>): Count {
  const t = emptyCount();
  for (const c of counts) add(t, c);
  return t;
}

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function validBuckets(v: unknown): v is Buckets {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  return Object.entries(v).every(
    ([key, features]) =>
      num(Number(key)) &&
      typeof features === "object" &&
      features !== null &&
      Object.values(features).every(
        (c) =>
          typeof c === "object" &&
          c !== null &&
          num((c as Count).sent) &&
          num((c as Count).failed) &&
          num((c as Count).saved) &&
          num((c as Count).cost),
      ),
  );
}

/** A file's content as totals, or undefined when it is not (another format, corrupt). */
export function parseTotals(raw: unknown): UsageTotals | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  const costs = r.costs ?? {};
  const costsOk =
    typeof costs === "object" &&
    costs !== null &&
    !Array.isArray(costs) &&
    Object.entries(costs).every(([k, c]) => num(Number(k)) && num(c));
  return r.version === 1 &&
    typeof r.window === "string" &&
    typeof r.org === "string" &&
    num(r.writtenAt) &&
    validBuckets(r.minutes) &&
    validBuckets(r.hours) &&
    costsOk
    ? ({ ...r, costs } as unknown as UsageTotals)
    : undefined;
}
