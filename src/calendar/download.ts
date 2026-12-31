// The one request of a calendar (061/FR-011, FR-012). Its address is a secret: it goes into no
// log and no error. Nothing here knows Azure DevOps sign-in, so no credential can go with it.
import type { RequestLog } from "../azdo/requestLog";
import { CalendarError, type CalendarFailure } from "../core/calendar/link";

const TIMEOUT_MS = 30_000;
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const FEATURE = "calendar";
/** Stands for the address in the request log. */
const ADDRESS = "(calendar link)";

export interface DownloadOptions {
  log: Pick<RequestLog, "add">;
  fetch?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
  maxBytes?: number;
}

/** The text behind an `https` calendar link. Throws `CalendarError` only, never with a cause. */
export async function downloadCalendar(link: string, options: DownloadOptions): Promise<string> {
  const now = options.now ?? Date.now;
  const started = now();
  // One deadline for the redirects and the body together.
  const signal = AbortSignal.timeout(options.timeoutMs ?? TIMEOUT_MS);
  const seen = { status: 0, bytes: undefined as number | undefined };
  let failure: CalendarFailure | undefined;
  try {
    return await read(link, options, signal, seen);
  } catch (error) {
    // Whatever fetch threw may quote the address: only the case is kept.
    failure = error instanceof CalendarError ? error.failure : "unreachable";
    throw new CalendarError(failure);
  } finally {
    options.log.add({
      time: started,
      method: "GET",
      url: ADDRESS,
      status: seen.status,
      durationMs: now() - started,
      feature: FEATURE,
      rateLimit: {},
      fromCache: false,
      ...(seen.bytes !== undefined ? { bytes: seen.bytes } : {}),
      ...(failure ? { note: failure } : {}),
    });
  }
}

async function read(
  link: string,
  options: DownloadOptions,
  signal: AbortSignal,
  seen: { status: number; bytes: number | undefined },
): Promise<string> {
  const fetchFn = options.fetch ?? fetch;
  let url = new URL(link);
  for (let redirects = 0; ; redirects++) {
    if (url.protocol !== "https:") throw new CalendarError("refused");
    seen.status = 0;
    const response = await fetchFn(url.href, {
      method: "GET",
      headers: { Accept: "text/calendar" },
      redirect: "manual",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal,
    });
    seen.status = response.status;
    if (response.ok) return readBody(response, options.maxBytes ?? MAX_BYTES, seen);

    void response.body?.cancel().catch(() => {});
    const location = response.headers.get("location");
    if (REDIRECTS.has(response.status) && location !== null) {
      if (redirects === MAX_REDIRECTS) throw new CalendarError("unreachable");
      url = new URL(location, url);
      continue;
    }
    const { status } = response;
    // "Try later" answers are not the provider saying no to the link.
    const refused = status >= 400 && status < 500 && status !== 408 && status !== 429;
    throw new CalendarError(refused ? "refused" : "unreachable");
  }
}

/** Reads the body piece by piece, so a huge one stops at the limit. */
async function readBody(
  response: Response,
  maxBytes: number,
  seen: { bytes: number | undefined },
): Promise<string> {
  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    seen.bytes = size;
    if (size > maxBytes) {
      void reader.cancel().catch(() => {});
      throw new CalendarError("tooLarge");
    }
    text += decoder.decode(value, { stream: true });
  }
  text += decoder.decode();
  seen.bytes = size;
  // A sign-in or error page answered with 200.
  const isPage = /^text\/html\b/i.test(response.headers.get("content-type") ?? "");
  if (isPage || /^\s*<(!doctype|html)\b/i.test(text)) throw new CalendarError("notACalendar");
  return text;
}
