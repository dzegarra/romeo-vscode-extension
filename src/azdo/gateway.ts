import { AzdoError } from "./errors";
import { currentFeature } from "./feature";
import {
  byteLength,
  formatBodyLines,
  readRateLimitHeaders,
  RequestLog,
  shortenUrl,
  type RequestRecord,
} from "./requestLog";

// The only module that calls fetch (006/FR-001). It adds the auth header, classifies
// failures (001/FR-013), limits concurrency per organization (006/FR-004), pauses on
// throttling (API-LIM-1), retries failed reads once (006/FR-010) and records every
// request. It never imports vscode, so it is tested with a stubbed fetch.

export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

/** Gives the `Authorization` header value for an organization; `undefined` = not signed in. */
export interface AuthProvider {
  authorization(org: string, options: { refresh: boolean }): Promise<string | undefined>;
}

export interface GatewayRequest {
  org: string;
  method: HttpMethod;
  /** Path below the organization, already encoded: `/My%20Project/_apis/wit/wiql`. */
  path: string;
  apiVersion: string;
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  contentType?: string;
  /** A POST that only reads (wiql, workitemsbatch): retried like a GET (006/FR-010). */
  read?: boolean;
  /** An absolute host instead of `https://dev.azure.com/{org}` (vssps, almsearch…). */
  baseUrl?: string;
  /**
   * A binary answer (an image): read with `Gateway.binary`, not `json`/`send`. The answer is
   * refused, before its body is read, when its `Content-Type` does not start with `contentTypePrefix`
   * or it is larger than `maxBytes`.
   */
  binary?: { contentTypePrefix: string; maxBytes: number };
  /**
   * The answer must be JSON: a redirect is not followed and a 2xx that is not `application/json`
   * is a failure (an HTML sign-in page answered with 200 must not pass for an answer).
   */
  jsonOnly?: true;
}

/** What `Gateway.binary` gives: the bytes, or why the answer was refused (nothing is kept then). */
export type BinaryAnswer =
  | { kind: "ok"; bytes: Uint8Array; contentType: string }
  | { kind: "refused"; reason: "contentType" | "tooLarge" };

type Outcome =
  | { ok: true; text: string; binary?: BinaryAnswer }
  | { ok: false; status: number; text: string };

export interface ThrottleState {
  org: string;
  /** Epoch milliseconds until which no request is sent; `undefined` when not paused. */
  until: number | undefined;
}

export interface GatewayOptions {
  auth: AuthProvider;
  fetch?: typeof fetch;
  log?: RequestLog;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  maxConcurrentPerOrg?: number;
  /** Wait before the single retry of a failed read. */
  retryDelayMs?: number;
}

/** Pause after a 429 that gave no Retry-After: the server delays up to 30 s before blocking (API-LIM-1). */
const DEFAULT_THROTTLE_MS = 30_000;
/** Below this share of `X-RateLimit-Limit` left, wait for the window to reset (capped). */
const LOW_REMAINING_SHARE = 0.1;
const MAX_LOW_REMAINING_PAUSE_MS = 60_000;

class Semaphore {
  private active = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(private readonly size: number) {}

  async acquire(): Promise<void> {
    if (this.active < this.size) {
      this.active++;
      return;
    }
    await new Promise<void>((resolve) => this.waiting.push(resolve));
  }

  get full(): boolean {
    return this.active >= this.size;
  }

  release(): void {
    const next = this.waiting.shift();
    if (next) next();
    else this.active--;
  }
}

interface ErrorBody {
  message?: string;
  typeKey?: string;
}

function parseErrorBody(text: string): ErrorBody {
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value === "object" && value !== null) {
      const v = value as Record<string, unknown>;
      // A rule refusal (API-WI-17) names the field in its first rule error: that is the message.
      const props = v["customProperties"] as { RuleValidationErrors?: unknown } | undefined;
      const errors = props?.RuleValidationErrors;
      const rule = Array.isArray(errors)
        ? (errors[0] as { errorMessage?: unknown } | undefined)?.errorMessage
        : undefined;
      return {
        message:
          typeof rule === "string" && rule
            ? rule
            : typeof v["message"] === "string"
              ? v["message"]
              : undefined,
        typeKey: typeof v["typeKey"] === "string" ? v["typeKey"] : undefined,
      };
    }
  } catch {
    // Not JSON (an HTML sign-in page, a proxy error…).
  }
  return {};
}

async function readBinary(
  res: Response,
  limits: { contentTypePrefix: string; maxBytes: number },
): Promise<BinaryAnswer> {
  const contentType = (res.headers.get("content-type") ?? "").trim();
  const declared = Number.parseInt(res.headers.get("content-length") ?? "", 10);
  const refuse = async (reason: "contentType" | "tooLarge"): Promise<BinaryAnswer> => {
    await res.body?.cancel().catch(() => undefined);
    return { kind: "refused", reason };
  };
  if (!contentType.toLowerCase().startsWith(limits.contentTypePrefix.toLowerCase())) {
    return refuse("contentType");
  }
  if (Number.isFinite(declared) && declared > limits.maxBytes) return refuse("tooLarge");
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength > limits.maxBytes) return { kind: "refused", reason: "tooLarge" };
  return { kind: "ok", bytes, contentType };
}

export class Gateway {
  private readonly fetchFn: typeof fetch;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly semaphores = new Map<string, Semaphore>();
  private readonly waitingCount = new Map<string, number>();
  private readonly pausedUntil = new Map<string, number>();
  private readonly throttleListeners = new Set<(state: ThrottleState) => void>();
  readonly log: RequestLog;

  constructor(private readonly options: GatewayOptions) {
    this.fetchFn = options.fetch ?? fetch;
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.log = options.log ?? new RequestLog();
  }

  /** Called when an organization becomes paused or free again (the view banner, 006 T013). */
  onThrottleChange(listener: (state: ThrottleState) => void): () => void {
    this.throttleListeners.add(listener);
    return () => this.throttleListeners.delete(listener);
  }

  /** A pause another window was given (006 FR-016): this one waits as long. */
  pauseUntil(org: string, until: number): void {
    if (until > this.now()) this.pause(org, until);
  }

  throttledUntil(org: string): number | undefined {
    const until = this.pausedUntil.get(org.toLowerCase());
    return until !== undefined && until > this.now() ? until : undefined;
  }

  /** Requests of the organization waiting for a slot; the avatar reads are not counted (016). */
  waiting(org: string): number {
    return this.waitingCount.get(org.toLowerCase()) ?? 0;
  }

  async json<T>(req: GatewayRequest): Promise<T> {
    const text = await this.send(req);
    return (text ? JSON.parse(text) : undefined) as T;
  }

  /** Sends the request and returns the body text of a 2xx answer; throws `AzdoError` otherwise. */
  async send(req: GatewayRequest): Promise<string> {
    return (await this.run(req)).text;
  }

  /**
   * A GET whose answer is binary (`req.binary` is required). Same auth, throttling, retry and
   * request record as `send`; the bytes are never logged. Throws `AzdoError` on a failure status.
   */
  async binary(req: GatewayRequest): Promise<BinaryAnswer> {
    const o = await this.run(req);
    return o.binary ?? { kind: "refused", reason: "contentType" };
  }

  private async run(req: GatewayRequest): Promise<Extract<Outcome, { ok: true }>> {
    const isRead = req.method === "GET" || req.read === true;
    let refreshed = false;
    let retried = false;
    for (;;) {
      const outcome = await this.attempt(req, refreshed);
      if (outcome.ok) return outcome;
      const { status } = outcome;
      if (status === 401 && !refreshed) {
        refreshed = true; // one retry with a fresh token
        continue;
      }
      if (isRead && !retried && (status >= 500 || status === 429)) {
        retried = true;
        if (status >= 500) await this.sleep(this.options.retryDelayMs ?? 1000);
        continue; // a 429 waits in attempt() for the pause to end
      }
      throw this.classify(outcome.status, outcome.text);
    }
  }

  private semaphore(org: string): Semaphore {
    const key = org.toLowerCase();
    let s = this.semaphores.get(key);
    if (!s) {
      s = new Semaphore(this.options.maxConcurrentPerOrg ?? 6);
      this.semaphores.set(key, s);
    }
    return s;
  }

  private async waitWhilePaused(org: string): Promise<void> {
    for (;;) {
      const until = this.throttledUntil(org);
      if (until === undefined) return;
      await this.sleep(until - this.now());
    }
  }

  private pause(org: string, until: number): void {
    const key = org.toLowerCase();
    const current = this.pausedUntil.get(key) ?? 0;
    if (until <= current) return;
    this.pausedUntil.set(key, until);
    for (const l of this.throttleListeners) l({ org, until });
  }

  private buildUrl(req: GatewayRequest): URL {
    const base = req.baseUrl ?? `https://dev.azure.com/${encodeURIComponent(req.org)}`;
    const url = new URL(base + req.path);
    for (const [k, v] of Object.entries(req.query ?? {})) {
      if (v !== undefined) url.searchParams.set(k, String(v));
    }
    url.searchParams.set("api-version", req.apiVersion);
    return url;
  }

  private async attempt(req: GatewayRequest, refresh: boolean): Promise<Outcome> {
    const authorization = await this.options.auth.authorization(req.org, { refresh });
    if (authorization === undefined) {
      throw new AzdoError("signInRequired", `Sign in to ${req.org} to continue.`);
    }
    const url = this.buildUrl(req);
    const feature = currentFeature();
    const semaphore = this.semaphore(req.org);
    await this.waitWhilePaused(req.org);
    const counted = feature !== "avatars" && semaphore.full;
    const key = req.org.toLowerCase();
    if (counted) this.waitingCount.set(key, (this.waitingCount.get(key) ?? 0) + 1);
    try {
      await semaphore.acquire();
    } finally {
      if (counted) this.waitingCount.set(key, (this.waitingCount.get(key) ?? 1) - 1);
    }
    const start = this.now();
    let answerText = "";
    const record: RequestRecord = {
      time: start,
      method: req.method,
      url: shortenUrl(url),
      host: url.host,
      status: 0,
      durationMs: 0,
      feature,
      rateLimit: {},
      fromCache: false,
    };
    try {
      let res: Response;
      try {
        res = await this.fetchFn(url, {
          method: req.method,
          headers: {
            Authorization: authorization,
            Accept: req.binary ? "*/*" : "application/json",
            ...(req.body !== undefined
              ? { "Content-Type": req.contentType ?? "application/json" }
              : {}),
          },
          body: req.body !== undefined ? JSON.stringify(req.body) : undefined,
          ...(req.jsonOnly ? { redirect: "manual" as const } : {}),
        });
      } catch {
        throw new AzdoError("offline", `Azure DevOps (${req.org}) cannot be reached.`);
      }
      const binary =
        req.binary && res.ok && res.status !== 203 ? await readBinary(res, req.binary) : undefined;
      const text = binary ? "" : await res.text();
      record.status = res.status;
      if (!binary) record.bytes = byteLength(text);
      answerText = text;
      const { rateLimit, cost } = readRateLimitHeaders(res.headers);
      record.rateLimit = rateLimit;
      if (cost !== undefined) record.cost = cost;
      this.applyThrottleHeaders(req.org, res.status, rateLimit);
      // 203 is the HTML sign-in page Azure DevOps answers for a refused PAT.
      if (res.status === 203) return { ok: false, status: 401, text: "" };
      if (req.jsonOnly && res.status >= 300 && res.status < 400) record.note = "redirect";
      if (req.jsonOnly && res.ok) {
        const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
        if (!type.includes("json")) {
          record.note = `not JSON: ${type || "no content type"}`;
          return { ok: false, status: res.status, text: type };
        }
      }
      if (res.ok) return { ok: true, text, binary };
      return { ok: false, status: res.status, text };
    } finally {
      record.durationMs = this.now() - start;
      this.log.add(record);
      // Opt-in bodies log (037/FR-014): after the response line, never a header.
      if (this.log.wantsDetail) {
        this.log.detail(
          formatBodyLines({
            query: [...url.searchParams]
              .filter(([k]) => k !== "api-version")
              .map(([k, v]) => `${k}=${v}`)
              .join("&"),
            body: req.body !== undefined ? JSON.stringify(req.body) : undefined,
            answer: answerText,
          }),
        );
      }
      semaphore.release();
    }
  }

  private applyThrottleHeaders(
    org: string,
    status: number,
    h: ReturnType<typeof readRateLimitHeaders>["rateLimit"],
  ): void {
    const now = this.now();
    const retryAfter = Number.parseFloat(h.retryAfter ?? "");
    if (Number.isFinite(retryAfter) && retryAfter > 0) {
      this.pause(org, now + retryAfter * 1000);
      return;
    }
    if (status === 429) {
      this.pause(org, now + DEFAULT_THROTTLE_MS);
      return;
    }
    const limit = Number.parseFloat(h.limit ?? "");
    const remaining = Number.parseFloat(h.remaining ?? "");
    if (
      Number.isFinite(limit) &&
      Number.isFinite(remaining) &&
      limit > 0 &&
      remaining / limit < LOW_REMAINING_SHARE
    ) {
      const reset = Number.parseFloat(h.reset ?? "");
      const resetAt = Number.isFinite(reset) ? reset * 1000 : now + MAX_LOW_REMAINING_PAUSE_MS;
      this.pause(org, Math.min(resetAt, now + MAX_LOW_REMAINING_PAUSE_MS));
    }
  }

  private classify(status: number, text: string): AzdoError {
    // A 2xx failure (jsonOnly): `text` is the media type that came back.
    if (status >= 200 && status < 300) {
      return new AzdoError(
        "http",
        `Azure DevOps answered ${status} with ${text || "no content type"}, not JSON.`,
        status,
      );
    }
    const { message, typeKey } = parseErrorBody(text);
    const short = (message ?? "").slice(0, 300);
    if (status === 401)
      return new AzdoError("signInRequired", "Azure DevOps refused the sign-in.", status, typeKey);
    if (
      status === 403 &&
      (typeKey === "AadUserStateException" || /not been materialized/i.test(short))
    ) {
      return new AzdoError(
        "identityNotAccepted",
        "This account has not opened the organization yet: open it once in a browser.",
        status,
        typeKey,
      );
    }
    if (status === 404 && /TF200016/.test(short)) {
      return new AzdoError(
        "projectNotFound",
        short || "The project does not exist or cannot be read.",
        status,
        typeKey,
      );
    }
    if (status === 429)
      return new AzdoError("throttled", "Azure DevOps asked to slow down.", status, typeKey);
    return new AzdoError("http", short || `Azure DevOps answered ${status}.`, status, typeKey);
  }
}
