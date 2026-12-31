import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  pick: vi.fn(),
  input: vi.fn(),
  info: vi.fn(),
  error: vi.fn(),
  open: vi.fn(),
}));

vi.mock("vscode", () => ({
  window: {
    showQuickPick: h.pick,
    showInputBox: h.input,
    showInformationMessage: h.info,
    showErrorMessage: h.error,
    withProgress: (_options: unknown, task: () => unknown) => task(),
  },
  env: { openExternal: h.open },
  Uri: { parse: (s: string) => s },
  ProgressLocation: { Notification: 15 },
  commands: { registerCommand: vi.fn() },
}));

import { CalendarError } from "../core/calendar/link";
import { connectCalendar, disconnectCalendar } from "./calendar";

const LINK = "https://cal.example.com/private-s3cret/basic.ics";
const NOW = new Date(2027, 0, 4, 10, 0).getTime(); // Monday

const deps = () => ({
  store: {
    connect: vi.fn(async (_link: string) => ({
      // Past, Monday, Saturday, ignored, the last day counted, the first one after.
      days: ["2027-01-01", "2027-01-04", "2027-01-09", "2027-01-11", "2027-04-02", "2027-04-05"],
      ignored: ["2027-01-11"],
    })),
    disconnect: vi.fn(async () => {}),
  },
  now: () => NOW,
});

const shown = () => JSON.stringify([h.pick, h.input, h.info, h.error].map((f) => f.mock.calls));

beforeEach(() => {
  vi.resetAllMocks();
  h.pick.mockImplementation(async (items: unknown[]) => items[0]);
  h.info.mockResolvedValue("Paste the link");
  h.input.mockResolvedValue(LINK);
});

describe("connectCalendar (061 US1)", () => {
  it("says what is kept before asking for the link, hidden, and counts the working days", async () => {
    const d = deps();
    await connectCalendar(d);
    expect(h.info.mock.calls[0]![1]).toMatchObject({ modal: true });
    expect((h.info.mock.calls[0]![1] as { detail: string }).detail).toContain("keeps only dates");
    expect(h.info.mock.invocationCallOrder[0]!).toBeLessThan(h.input.mock.invocationCallOrder[0]!);
    expect(h.input.mock.calls[0]![0]).toMatchObject({ password: true });
    expect(d.store.connect).toHaveBeenCalledWith(LINK);
    expect(h.info).toHaveBeenLastCalledWith(
      "Calendar connected: 2 possible days off in the next 3 months",
    );
    expect(shown()).not.toContain("s3cret");
  });

  it("says 0 days when there are none", async () => {
    const d = deps();
    d.store.connect.mockResolvedValue({ days: [], ignored: [] });
    await connectCalendar(d);
    expect(h.info).toHaveBeenLastCalledWith(
      "Calendar connected: 0 possible days off in the next 3 months",
    );
  });

  it("opens the provider's settings when asked, and offers none for another", async () => {
    h.info.mockResolvedValueOnce("Go to Google Calendar settings");
    await connectCalendar(deps());
    expect(h.open).toHaveBeenCalledWith("https://calendar.google.com/calendar/r/settings");

    h.info.mockClear();
    h.pick.mockImplementation(async (items: unknown[]) => items[2]);
    await connectCalendar(deps());
    expect(h.info.mock.calls[0]!.slice(2)).toEqual(["Paste the link"]);
  });

  it("reads nothing when any step is closed", async () => {
    const d = deps();
    h.pick.mockResolvedValueOnce(undefined);
    await connectCalendar(d);
    h.info.mockResolvedValueOnce(undefined);
    await connectCalendar(d);
    h.input.mockResolvedValueOnce(undefined);
    await connectCalendar(d);
    expect(d.store.connect).not.toHaveBeenCalled();
  });

  it.each([
    [
      new CalendarError("refused"),
      "The calendar was refused. The link may be wrong or turned off.",
    ],
    [new Error(`no: ${LINK}`), "The calendar could not be connected."],
  ])("says what went wrong without the link", async (error, message) => {
    const d = deps();
    d.store.connect.mockRejectedValue(error);
    await connectCalendar(d);
    expect(h.error).toHaveBeenCalledWith(message);
    expect(shown()).not.toContain("s3cret");
  });

  it("disconnects", async () => {
    const d = deps();
    await disconnectCalendar(d);
    expect(d.store.disconnect).toHaveBeenCalled();
  });
});
