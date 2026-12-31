import { describe, expect, it } from "vitest";
import {
  CalendarError,
  type CalendarFailure,
  calendarFailureMessage,
  parseCalendarLink,
} from "./link";

describe("parseCalendarLink", () => {
  it("keeps an https link, without the spaces around it", () => {
    expect(parseCalendarLink("  https://example.com/a%40b/private-1/basic.ics?x=1\n")).toBe(
      "https://example.com/a%40b/private-1/basic.ics?x=1",
    );
  });

  it("reads a webcal link over https", () => {
    expect(parseCalendarLink("WEBCAL://example.com/cal.ics")).toBe("https://example.com/cal.ics");
  });

  it.each([
    "",
    "my calendar",
    "example.com/cal.ics",
    "http://example.com/secret.ics",
    "file:///tmp/secret.ics",
    "https:example.com/secret.ics",
    "https://",
    "https://exa mple.com/secret.ics",
    "https://[secret",
  ])("rejects %j as not a calendar", (text) => {
    let error: unknown;
    try {
      parseCalendarLink(text);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(CalendarError);
    expect((error as CalendarError).failure).toBe("notACalendar");
    expect((error as CalendarError).message).toBe("notACalendar");
  });
});

describe("calendarFailureMessage", () => {
  it("has a different message for each case", () => {
    const failures: CalendarFailure[] = ["unreachable", "refused", "notACalendar", "tooLarge"];
    expect(new Set(failures.map(calendarFailureMessage)).size).toBe(4);
  });
});
