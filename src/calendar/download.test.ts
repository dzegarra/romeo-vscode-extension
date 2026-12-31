import { describe, expect, it } from "vitest";

import { formatLogLine, RequestLog } from "../azdo/requestLog";
import { CalendarError } from "../core/calendar/link";
import { downloadCalendar, type DownloadOptions } from "./download";

const SECRET = "private-token-123";
const LINK = `https://calendar.example/ical/${SECRET}/basic.ics`;
const ICS = "BEGIN:VCALENDAR\r\nSUMMARY:Día libre\r\nEND:VCALENDAR\r\n";

type Call = { url: string; init: RequestInit };

function setup(answer: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const log = new RequestLog();
  const lines: string[] = [];
  const bodies: string[] = [];
  log.setWriter((r) => lines.push(formatLogLine(r)));
  log.setDetailWriter((l) => bodies.push(...l));
  const calls: Call[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return answer(url, init);
  }) as typeof fetch;
  const run = (extra: Partial<DownloadOptions> = {}) =>
    downloadCalendar(LINK, { log, fetch: fetchFn, ...extra });
  return { run, calls, lines, bodies, log };
}

const redirect = (location: string, status = 302) =>
  new Response(null, { status, headers: { location } });

/** The error of a failed read, checked to say nothing of the address. */
async function failureOf(promise: Promise<string>): Promise<string> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(CalendarError);
  const e = error as CalendarError;
  expect(e.cause).toBeUndefined();
  expect(`${e.message} ${e.stack} ${JSON.stringify(e)}`).not.toContain(SECRET);
  return e.failure;
}

describe("downloadCalendar", () => {
  it("returns the text, sends no credential and logs one line without the address", async () => {
    const t = setup(() => new Response(ICS));
    await expect(t.run()).resolves.toBe(ICS);
    const { init } = t.calls[0]!;
    expect(init.headers).toEqual({ Accept: "text/calendar" });
    expect(init.credentials).toBe("omit");
    expect(init.redirect).toBe("manual");
    expect(t.lines).toHaveLength(1);
    expect(t.lines[0]).toContain(`GET 200`);
    expect(t.lines[0]).toContain(`${Buffer.byteLength(ICS)} B  calendar`);
    expect(t.lines[0]).not.toMatch(/example|private-token|basic/);
    expect(t.bodies).toEqual([]);
  });

  it("follows https redirects one by one, relative ones too", async () => {
    const t = setup((url) => {
      if (url === LINK) return redirect("https://other.example/a");
      if (url === "https://other.example/a") return redirect("/b", 301);
      return new Response(ICS);
    });
    await expect(t.run()).resolves.toBe(ICS);
    expect(t.calls.map((c) => c.url)).toEqual([
      LINK,
      "https://other.example/a",
      "https://other.example/b",
    ]);
    expect(t.lines).toHaveLength(1);
  });

  it("does not follow a redirect to http", async () => {
    const t = setup(() => redirect(`http://calendar.example/${SECRET}`));
    expect(await failureOf(t.run())).toBe("refused");
    expect(t.calls).toHaveLength(1);
    expect(t.lines[0]).not.toContain(SECRET);
  });

  it("stops a redirect loop", async () => {
    const t = setup(() => redirect(LINK));
    expect(await failureOf(t.run())).toBe("unreachable");
    expect(t.calls).toHaveLength(6);
  });

  it.each([
    [401, "refused"],
    [404, "refused"],
    [429, "unreachable"],
    [503, "unreachable"],
  ])("maps status %i to %s", async (status, failure) => {
    const t = setup(() => new Response("no", { status }));
    expect(await failureOf(t.run())).toBe(failure);
    expect(t.lines[0]).toContain(`GET ${status}`);
  });

  it("drops what a network error says, which may quote the address", async () => {
    const t = setup(() => {
      throw new TypeError(`fetch failed: ${LINK}`, { cause: new Error(LINK) });
    });
    expect(await failureOf(t.run())).toBe("unreachable");
    expect(t.lines[0]).toContain("GET network");
    expect(t.lines[0]).not.toContain(SECRET);
  });

  it("stops reading at the size limit", async () => {
    let cancelled = false;
    const endless = new ReadableStream<Uint8Array>({
      pull: (c) => c.enqueue(new Uint8Array(600)),
      cancel: () => {
        cancelled = true;
      },
    });
    const t = setup(() => new Response(endless));
    expect(await failureOf(t.run({ maxBytes: 1000 }))).toBe("tooLarge");
    expect(cancelled).toBe(true);
    expect(t.lines[0]).toContain("1200 B");
  });

  it("stops after the time limit, also while the body arrives", async () => {
    const t = setup((_, { signal }) => {
      const stalled = new ReadableStream<Uint8Array>({
        start: (c) => signal!.addEventListener("abort", () => c.error(signal!.reason)),
      });
      return new Response(stalled);
    });
    expect(await failureOf(t.run({ timeoutMs: 20 }))).toBe("unreachable");
  });

  it.each([
    ["text/html; charset=utf-8", "Sign in"],
    ["text/plain", "\n<!DOCTYPE html><html></html>"],
  ])("says a web page is no calendar (%s)", async (type, body) => {
    const t = setup(() => new Response(body, { headers: { "content-type": type } }));
    expect(await failureOf(t.run())).toBe("notACalendar");
  });

  it("says nothing of an address it cannot parse", async () => {
    const t = setup(() => new Response(ICS));
    expect(await failureOf(downloadCalendar(SECRET, { log: t.log }))).toBe("unreachable");
  });
});
