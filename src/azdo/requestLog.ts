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
  /** The server name, e.g. `analytics.dev.azure.com` (a host is not a secret). */
  host?: string;
  /** HTTP status, or 0 when the network failed. */
  status: number;
  durationMs: number;
  feature: string;
  rateLimit: RateLimitHeaders;
  /** `X-RateLimit-Cost` in TSTUs (API-LIM-4), when the answer had it. */
  cost?: number;
  fromCache: boolean;
  /** Why the answer was refused although it came back, e.g. `not JSON: text/html`. */
  note?: string;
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

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

/** The user's local clock time with milliseconds: `14:03:22.118`. */
export function localTimeWithMs(t: number): string {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
}

/** One line for the Output channel: time, method, status, duration, feature, host and path. No query values, no token. */
export function formatRequestLine(
  r: RequestRecord,
  clock: (t: number) => string = localTimeWithMs,
): string {
  const status = r.status === 0 ? "network" : String(r.status);
  const wait = r.rateLimit.retryAfter ?? r.rateLimit.delay;
  const throttle = wait !== undefined ? `  throttled (wait ${wait})` : "";
  const note = r.note ? `  (${r.note})` : "";
  return `[${clock(r.time)}] ${r.method} ${status} ${r.durationMs} ms  ${r.feature}  ${r.host ?? ""}${r.url}${throttle}${note}`;
}

/** What the Analytics sprint-count request sent and got (opt-in setting `diagnostics.logAnalytics`). */
export interface AnalyticsDiagnostics {
  /** The decoded `$apply` value, as sent. */
  filter: string;
  /** The rows as received (raw values), StateCategory and Count only. */
  rows: { StateCategory?: unknown; Count?: unknown }[];
  /** The total sprintCounts computed, before foldCounts. */
  total: number;
}

/** Two indented lines for the Output channel: the filter sent and the answer received. */
export function formatAnalyticsLines(d: AnalyticsDiagnostics): string[] {
  return [`  filter: ${d.filter}`, `  answer: ${JSON.stringify(d.rows)} total ${d.total}`];
}

export class RequestLog {
  private writer: ((r: RequestRecord) => void) | undefined;
  private detailWriter: ((lines: readonly string[]) => void) | undefined;

  private readonly records: RequestRecord[] = [];
  private readonly listeners = new Set<(r: RequestRecord) => void>();
  private readonly totals = new Map<string, FeatureTotals>();
  readonly startedAt: number;

  constructor(
    private readonly maxRecords = 5000,
    private readonly maxAgeMs = 60 * 60 * 1000,
    now: () => number = Date.now,
  ) {
    this.startedAt = now();
  }

  /** Called with every request that was sent (not the cache hits). Undefined: nothing is built. */
  setWriter(writer: ((r: RequestRecord) => void) | undefined): void {
    this.writer = writer;
  }

  /** Extra lines under a request's line (opt-in). Undefined: nothing is built. */
  setDetailWriter(writer: ((lines: readonly string[]) => void) | undefined): void {
    this.detailWriter = writer;
  }

  get wantsDetail(): boolean {
    return this.detailWriter !== undefined;
  }

  detail(lines: readonly string[]): void {
    if (!this.detailWriter) return;
    try {
      this.detailWriter(lines);
    } catch {
      // A diagnostic: never fails the request.
    }
  }

  /** Called with every record, cache hits included (037 usage totals). Returns the way to stop. */
  onRecord(listener: (r: RequestRecord) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  add(record: RequestRecord): void {
    this.records.push(record);
    for (const l of this.listeners) {
      try {
        l(record);
      } catch {
        // A diagnostic: never fails the request.
      }
    }
    if (!record.fromCache && this.writer) {
      try {
        this.writer(record);
      } catch {
        // The log is a diagnostic: a failing writer never fails the request.
      }
    }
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
