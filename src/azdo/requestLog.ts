// The record of every request (006/FR-001): enough to explain the extension's cost,
// nothing that could leak (no token, no query values, no body, no title).

export interface RateLimitHeaders {
  retryAfter?: string;
  resource?: string;
  delay?: string;
  limit?: string;
  remaining?: string;
  reset?: string;
}

export interface RequestRecord {
  /** Epoch milliseconds when the request started. */
  time: number;
  method: string;
  /** Path without query values: `/org/_apis/wit/wiql?api-version&timePrecision`. */
  url: string;
  /** HTTP status, or 0 when the network failed. */
  status: number;
  durationMs: number;
  feature: string;
  rateLimit: RateLimitHeaders;
  /** `X-RateLimit-Cost` in TSTUs (API-LIM-4), when the answer had it. */
  cost?: number;
  fromCache: boolean;
}

const RATE_LIMIT_HEADERS: Record<keyof RateLimitHeaders, string> = {
  retryAfter: "retry-after",
  resource: "x-ratelimit-resource",
  delay: "x-ratelimit-delay",
  limit: "x-ratelimit-limit",
  remaining: "x-ratelimit-remaining",
  reset: "x-ratelimit-reset",
};

export function readRateLimitHeaders(headers: Headers): {
  rateLimit: RateLimitHeaders;
  cost?: number;
} {
  const rateLimit: RateLimitHeaders = {};
  for (const [key, name] of Object.entries(RATE_LIMIT_HEADERS) as [
    keyof RateLimitHeaders,
    string,
  ][]) {
    const value = headers.get(name);
    if (value !== null) rateLimit[key] = value;
  }
  const cost = Number.parseFloat(headers.get("x-ratelimit-cost") ?? "");
  return Number.isFinite(cost) ? { rateLimit, cost } : { rateLimit };
}

// A descriptor (`aad.…`, `msa.…`, `svc.…`) or an identity id names a person: not for the log (016/FR-007).
const DESCRIPTOR =
  /^(aad|msa|svc|bnd|win|vss|vssgp|s2s|ukn|scp|acs|imp|gh|ghb|clientcredentials)\.[\w-]+$/i;

function maskIdentities(path: string): string {
  const parts = path.split("/");
  for (let i = 1; i < parts.length; i++) {
    const before = (parts[i - 1] ?? "").toLowerCase();
    if (before === "descriptors") parts[i] = "{id}";
    else if (before === "subjects" || before === "memberavatars" || DESCRIPTOR.test(parts[i]!)) {
      parts[i] = "{descriptor}";
    }
  }
  return parts.join("/");
}

/** Keeps the path (descriptors and identity ids masked) and the names of the query parameters, drops their values. */
export function shortenUrl(url: string | URL): string {
  const u = typeof url === "string" ? new URL(url) : url;
  const path = maskIdentities(u.pathname);
  const names = [...new Set(u.searchParams.keys())];
  return names.length > 0 ? `${path}?${names.join("&")}` : path;
}

/** Counts per feature since the session started (records older than an hour are dropped). */
export interface FeatureTotals {
  requests: number;
  errors: number;
  fromCache: number;
  cost: number;
}

export const isFailure = (r: Pick<RequestRecord, "status">): boolean =>
  r.status === 0 || r.status >= 400;

export class RequestLog {
  private readonly records: RequestRecord[] = [];
  private readonly totals = new Map<string, FeatureTotals>();
  readonly startedAt: number;

  constructor(
    private readonly maxRecords = 5000,
    private readonly maxAgeMs = 60 * 60 * 1000,
    now: () => number = Date.now,
  ) {
    this.startedAt = now();
  }

  add(record: RequestRecord): void {
    this.records.push(record);
    const t = this.totalsOf(record.feature);
    if (record.fromCache) t.fromCache++;
    else {
      t.requests++;
      if (isFailure(record)) t.errors++;
      t.cost += record.cost ?? 0;
    }
    const oldest = record.time - this.maxAgeMs;
    while (
      this.records.length > this.maxRecords ||
      (this.records[0] && this.records[0].time < oldest)
    ) {
      this.records.shift();
    }
  }

  /** A request a cache answered instead (006 story 3): counted, nothing sent. */
  cacheHit(feature: string, time: number = Date.now()): void {
    this.add({
      time,
      method: "",
      url: "",
      status: 200,
      durationMs: 0,
      feature,
      rateLimit: {},
      fromCache: true,
    });
  }

  all(): readonly RequestRecord[] {
    return this.records;
  }

  /** Totals per feature since the session started. */
  sinceStart(): ReadonlyMap<string, FeatureTotals> {
    return this.totals;
  }

  private totalsOf(feature: string): FeatureTotals {
    let t = this.totals.get(feature);
    if (!t) {
      t = { requests: 0, errors: 0, fromCache: 0, cost: 0 };
      this.totals.set(feature, t);
    }
    return t;
  }
}
