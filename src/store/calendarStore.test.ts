import { describe, expect, it, vi } from "vitest";
import { CalendarError } from "../core/calendar/link";
import { CALENDAR_SECRET, CalendarStore } from "./calendarStore";

const LINK = "https://cal.example.com/private-s3cret/basic.ics";
const HOUR = 3_600_000;
const START = new Date(2027, 0, 4, 10, 0).getTime();

/** A made-up calendar with one all-day busy event on each date. */
const ics = (...dates: string[]) =>
  [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    ...dates.flatMap((date, i) => [
      "BEGIN:VEVENT",
      `UID:${i}`,
      `DTSTART;VALUE=DATE:${date.replaceAll("-", "")}`,
      "SUMMARY:Holiday",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ].join("\r\n");

function fakeSecrets() {
  const values = new Map<string, string>();
  const listeners = new Set<(e: { key: string }) => void>();
  const fire = (key: string) => listeners.forEach((l) => l({ key }));
  return {
    values,
    fire,
    get: async (key: string) => values.get(key),
    store: async (key: string, value: string) => {
      values.set(key, value);
      fire(key);
    },
    delete: async (key: string) => {
      values.delete(key);
      fire(key);
    },
    onDidChange: (l: (e: { key: string }) => void) => {
      listeners.add(l);
      return { dispose: () => listeners.delete(l) };
    },
  };
}

function setup() {
  const secrets = fakeSecrets();
  const clock = { now: START };
  const download = vi.fn(async (_link: string) => ics("2027-01-05"));
  const make = () =>
    new CalendarStore({ secrets, download, dailyTargetHours: () => 8, now: () => clock.now });
  const stored = () => JSON.parse(secrets.values.get(CALENDAR_SECRET)!) as Record<string, unknown>;
  return { secrets, clock, download, store: make(), make, stored };
}

/** A download that answers when told to. */
function held() {
  let answer!: (text: string) => void;
  let fail!: (error: Error) => void;
  const promise = new Promise<string>((resolve, reject) => {
    answer = resolve;
    fail = reject;
  });
  return { promise, answer, fail };
}

describe("CalendarStore", () => {
  it("is not connected without a secret, or with a damaged one", async () => {
    const { store, secrets, download } = setup();
    expect(await store.state()).toEqual({ connected: false });
    for (const raw of ["{broken", "null", '{"link":1}']) {
      secrets.values.set(CALENDAR_SECRET, raw);
      expect(await store.state()).toEqual({ connected: false });
      await store.read(true);
    }
    expect(download).not.toHaveBeenCalled();
  });

  it("saves on a link that works, and its state never holds the link", async () => {
    const { store, download, stored } = setup();
    const changes = vi.fn();
    store.onDidChange(changes);
    const result = await store.connect(LINK.replace("https", "webcal"));
    expect(download).toHaveBeenCalledWith(LINK);
    expect(result.days).toEqual(["2027-01-05"]);
    expect(stored()).toEqual({
      link: LINK,
      days: ["2027-01-05"],
      ignored: [],
      readAt: START,
      triedAt: START,
    });
    const state = await store.state();
    expect(state).toEqual({
      connected: true,
      days: ["2027-01-05"],
      ignored: [],
      readAt: START,
      failed: false,
    });
    expect(JSON.stringify([result, state])).not.toContain("s3cret");
    expect(changes).toHaveBeenCalledTimes(1);
  });

  it("saves nothing on a link that fails, and keeps the one before", async () => {
    const { store, download, secrets, stored } = setup();
    download.mockRejectedValueOnce(new CalendarError("refused"));
    await expect(store.connect(LINK)).rejects.toMatchObject({ failure: "refused" });
    download.mockResolvedValueOnce("<html></html>");
    await expect(store.connect(LINK)).rejects.toMatchObject({ failure: "notACalendar" });
    await expect(store.connect("http://x")).rejects.toBeInstanceOf(CalendarError);
    expect(secrets.values.size).toBe(0);

    await store.connect(LINK);
    download.mockRejectedValueOnce(new CalendarError("refused"));
    await expect(store.connect("https://other.example.com/a.ics")).rejects.toThrow();
    expect(stored().link).toBe(LINK);
  });

  it("replaces the link and keeps the upcoming ignored days", async () => {
    const { store, clock, stored } = setup();
    await store.connect(LINK);
    await store.ignore(["2027-01-05", "2027-03-01", "2026-12-01"]);
    expect(stored().ignored).toEqual(["2027-01-05", "2027-03-01"]);
    clock.now = new Date(2027, 1, 1).getTime();
    await store.connect("https://other.example.com/a.ics");
    expect(stored()).toMatchObject({
      link: "https://other.example.com/a.ics",
      ignored: ["2027-03-01"],
    });
  });

  it("ignores, restores and drops past days", async () => {
    const { store, clock } = setup();
    await store.ignore(["2027-01-05"]);
    expect(await store.state()).toEqual({ connected: false });
    await store.connect(LINK);
    await Promise.all([store.ignore(["2027-01-08"]), store.ignore(["2027-01-05", "2027-01-08"])]);
    expect(await store.state()).toMatchObject({ ignored: ["2027-01-05", "2027-01-08"] });
    await store.restore(["2027-01-08"]);
    expect(await store.state()).toMatchObject({ ignored: ["2027-01-05"] });
    clock.now = new Date(2027, 0, 6).getTime();
    expect(await store.state()).toMatchObject({ ignored: [] });
  });

  it("reads by itself only when the last try is over 24 hours old; forced reads do not wait", async () => {
    const { store, clock, download } = setup();
    await store.connect(LINK);
    download.mockClear();
    clock.now = START + 24 * HOUR;
    await store.read();
    expect(download).not.toHaveBeenCalled();
    await store.read(true);
    expect(download).toHaveBeenCalledTimes(1);
    clock.now += 24 * HOUR + 1;
    await store.read();
    expect(download).toHaveBeenCalledTimes(2);
  });

  it("keeps the days of a failed read, which counts as the day's read", async () => {
    const { store, clock, download, stored } = setup();
    await store.connect(LINK);
    download.mockRejectedValue(new Error(`boom ${LINK}`));
    clock.now = START + 25 * HOUR;
    await store.read();
    expect(stored()).toMatchObject({ days: ["2027-01-05"], readAt: START, triedAt: clock.now });
    expect(await store.state()).toMatchObject({ failed: true, readAt: START });
    download.mockClear();
    clock.now += HOUR;
    await store.read();
    expect(download).not.toHaveBeenCalled();
  });

  it("does not download what another window has just read", async () => {
    const { store, make, clock, download } = setup();
    await store.connect(LINK);
    const other = make();
    download.mockClear();
    clock.now = START + 25 * HOUR;
    await other.read();
    await store.read();
    expect(download).toHaveBeenCalledTimes(1);
  });

  it("runs one read at a time", async () => {
    const { store, clock, download } = setup();
    await store.connect(LINK);
    download.mockClear();
    const answer = held();
    download.mockReturnValueOnce(answer.promise);
    clock.now = START + 25 * HOUR;
    const reads = [store.read(), store.read(true), store.read()];
    await vi.waitFor(() => expect(download).toHaveBeenCalled());
    answer.answer(ics());
    await Promise.all(reads);
    expect(download).toHaveBeenCalledTimes(1);
  });

  it("forces a read asked while a running one has nothing to download", async () => {
    const { store, download } = setup();
    await store.connect(LINK);
    download.mockClear();
    await Promise.all([store.read(), store.read(true)]);
    expect(download).toHaveBeenCalledTimes(1);
  });

  it.each(["answer", "fail"] as const)(
    "never undoes a disconnect made during a download (%s)",
    async (end) => {
      const { store, download, secrets } = setup();
      await store.connect(LINK);
      const answer = held();
      download.mockReturnValueOnce(answer.promise);
      const read = store.read(true);
      await vi.waitFor(() => expect(download).toHaveBeenCalledTimes(2));
      await store.disconnect();
      if (end === "answer") answer.answer(ics());
      else answer.fail(new CalendarError("unreachable"));
      await read;
      expect(secrets.values.size).toBe(0);
    },
  );

  it("keeps an ignore made during a download", async () => {
    const { store, download, stored } = setup();
    await store.connect(LINK);
    const answer = held();
    download.mockReturnValueOnce(answer.promise);
    const read = store.read(true);
    await vi.waitFor(() => expect(download).toHaveBeenCalledTimes(2));
    await store.ignore(["2027-01-05"]);
    answer.answer(ics("2027-02-01"));
    await read;
    expect(stored()).toMatchObject({ days: ["2027-02-01"], ignored: ["2027-01-05"] });
  });

  it("fires when the calendar secret changes, in any window, and for no other secret", () => {
    const { store, secrets } = setup();
    const changes = vi.fn();
    store.onDidChange(changes);
    secrets.fire("romeo-azdo.pat.org");
    expect(changes).not.toHaveBeenCalled();
    secrets.fire(CALENDAR_SECRET);
    expect(changes).toHaveBeenCalledTimes(1);
  });
});
