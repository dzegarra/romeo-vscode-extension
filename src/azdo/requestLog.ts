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

/** Keeps the path and the names of the query parameters, drops their values. */
export function shortenUrl(url: string | URL): string {
  const u = typeof url === "string" ? new URL(url) : url;
  const names = [...new Set(u.searchParams.keys())];
  return names.length > 0 ? `${u.pathname}?${names.join("&")}` : u.pathname;
}

export class RequestLog {
  private readonly records: RequestRecord[] = [];

  constructor(
    private readonly maxRecords = 5000,
    private readonly maxAgeMs = 60 * 60 * 1000,
  ) {}

  add(record: RequestRecord): void {
    this.records.push(record);
    const oldest = record.time - this.maxAgeMs;
    while (
      this.records.length > this.maxRecords ||
      (this.records[0] && this.records[0].time < oldest)
    ) {
      this.records.shift();
    }
  }

  all(): readonly RequestRecord[] {
    return this.records;
  }
}
