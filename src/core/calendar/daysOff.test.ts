import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { calendarDaysOff } from "./daysOff";

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}.ics`, import.meta.url), "utf8");

const read = (text: string, dailyTargetHours = 8, deadline = Date.now() + 30_000) =>
  calendarDaysOff(text, { today: "2026-12-31", dailyTargetHours, deadline });

const calendar = (events: string[]) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", ...events, "END:VCALENDAR"].join("\r\n");

const event = (...lines: string[]) => ["BEGIN:VEVENT", ...lines, "END:VEVENT"].join("\r\n");

describe("calendarDaysOff", () => {
  it("gives the busy all-day dates from today to 400 days ahead, once each", async () => {
    expect(await read(fixture("google-all-day"))).toEqual([
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-08",
      "2027-01-09",
      "2027-01-10",
      "2027-01-20",
      "2028-02-04",
    ]);
  });

  it("counts each occurrence on its real date, without the skipped, cancelled or freed", async () => {
    expect(await read(fixture("google-repeating"))).toEqual([
      "2027-01-04",
      "2027-01-21",
      "2027-02-08",
      "2027-03-02",
    ]);
  });

  it("counts events with times only when out of office for the daily target", async () => {
    expect(await read(fixture("google-timed"))).toEqual([
      "2027-01-05",
      "2027-01-12",
      "2027-01-14",
      "2027-02-01",
      "2027-02-17",
    ]);
  });

  it("follows the daily target", async () => {
    expect(await read(fixture("google-timed"), 6)).toContain("2027-01-06");
  });

  it("takes the date of a zoned time in the computer's time zone", async () => {
    const text = calendar([
      event(
        "UID:utc",
        "DTSTART:20270105T000000Z",
        "DTEND:20270107T000000Z",
        "X-MICROSOFT-CDO-BUSYSTATUS:OOF",
      ),
    ]);
    const noon = new Date(Date.UTC(2027, 0, 5, 12));
    const local = [noon.getFullYear(), noon.getMonth() + 1, noon.getDate()]
      .map((part) => String(part).padStart(2, "0"))
      .join("-");

    expect(await read(text)).toContain(local);
  });

  describe("an Outlook calendar", () => {
    const localDate = (instant: string) => {
      const date = new Date(instant);
      return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map((part) => String(part).padStart(2, "0"))
        .join("-");
    };

    it("gives busy and out-of-office all-day dates, up to the last day of a series", async () => {
      // Before the first zoned event, so the same in every time zone.
      const allDay = (await read(fixture("outlook"))).filter((day) => day < "2027-02-13");

      expect(allDay).toEqual([
        "2027-01-08",
        "2027-01-09",
        "2027-01-10",
        "2027-01-12",
        "2027-01-22",
        "2027-01-29",
        "2027-02-05",
        "2027-02-12",
      ]);
    });

    it("reads Windows time zone names, skipped and moved occurrences", async () => {
      const days = await read(fixture("outlook"));

      // Each occurrence lasts two days from Monday's midnight in Central Europe: its middle
      // instant lies in a day it covers whole, in any time zone.
      expect(days).toContain(localDate("2027-02-15T23:00:00Z"));
      expect(days).toContain(localDate("2027-03-08T23:00:00Z"));
      expect(days).not.toContain(localDate("2027-02-22T23:00:00Z"));
      expect(days).not.toContain(localDate("2027-03-01T23:00:00Z"));
    });
  });

  it("ignores all-day events marked free or tentative by the out-of-office property", async () => {
    const marked = (status: string, day: string) =>
      event(`UID:${status}`, `DTSTART;VALUE=DATE:${day}`, `X-MICROSOFT-CDO-BUSYSTATUS:${status}`);

    expect(
      await read(
        calendar([
          marked("FREE", "20270104"),
          marked("TENTATIVE", "20270105"),
          marked("OOF", "20270106"),
        ]),
      ),
    ).toEqual(["2027-01-06"]);
  });

  it("gives no date for an empty calendar", async () => {
    expect(await read(calendar([]))).toEqual([]);
  });

  it.each(["", "<!DOCTYPE html><html><body>Sign in</body></html>", "BEGIN:VCARD\r\nEND:VCARD"])(
    "rejects text that is not a calendar: %j",
    async (text) => {
      await expect(read(text)).rejects.toMatchObject({ failure: "notACalendar" });
    },
  );

  it("gives up when the deadline has passed", async () => {
    await expect(read(fixture("google-repeating"), 8, Date.now() - 1)).rejects.toMatchObject({
      failure: "tooLarge",
    });
  });

  it("reads 2,000 events in under 1 second", async () => {
    const events = Array.from({ length: 2000 }, (_, index) => {
      const day = `202${index % 7}0${(index % 9) + 1}1${index % 9}`;
      if (index % 50 === 0) {
        // Endless daily meetings: never expanded.
        return event(`UID:${index}`, "DTSTART:20150101T090000Z", "RRULE:FREQ=DAILY");
      }
      if (index % 50 === 1) {
        return event(`UID:${index}`, "DTSTART;VALUE=DATE:20200106", "RRULE:FREQ=WEEKLY");
      }
      return event(
        `UID:${index}`,
        `DTSTART:${day}T090000Z`,
        `DTEND:${day}T100000Z`,
        "SUMMARY:Made-up meeting",
      );
    });
    const started = performance.now();

    const days = await read(calendar(events));

    expect(performance.now() - started).toBeLessThan(1000);
    expect(days.length).toBeGreaterThan(50);
  });
});
