import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import type { CalendarDifference } from "../../../core/calendar/compare.ts";
import { buildSharedModel } from "../../planner/sharedBoard.ts";
import {
  SHARED_ACTIVITIES,
  SHARED_DATA,
  SHARED_NAMES,
  SHARED_RELEASE_END,
  SHARED_TODAY,
} from "../../planner/sharedFixtures.ts";
import { SharedCapacity } from "../SharedCapacity/SharedCapacity.tsx";
import type { CalendarDaysOffData } from "./types.ts";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  host = undefined;
});

const model = buildSharedModel({
  data: SHARED_DATA,
  today: SHARED_TODAY,
  releaseEnd: SHARED_RELEASE_END,
  names: SHARED_NAMES,
  activities: SHARED_ACTIVITIES,
});

const difference: CalendarDifference = {
  kind: "toAdd",
  start: "2027-01-22",
  end: "2027-01-25",
  days: ["2027-01-22", "2027-01-25"],
  sprints: [{ teamId: "a", sprintId: "45" }],
};

function render(readOnly = false) {
  const calendar: CalendarDaysOffData = {
    differences: [difference],
    ignored: [],
    onAdd: vi.fn(),
    onIgnore: vi.fn(),
    onRestore: vi.fn(),
    onRetry: vi.fn(),
    onConnectAgain: vi.fn(),
  };
  host = document.createElement("div");
  host.style.width = "700px";
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root!.render(<SharedCapacity model={model} me="you" calendar={calendar} readOnly={readOnly} />),
  );
  return calendar;
}

const button = (name: string): HTMLButtonElement | undefined =>
  [...document.querySelectorAll("button")].find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent) === name,
  );

const press = async (name: string) => {
  await vi.waitFor(() => expect(button(name)).toBeDefined());
  await act(() => userEvent.click(button(name)!));
};

const mark = () => host!.querySelector<HTMLElement>('[aria-label="Possible day off Jan 22 – 25"]');

describe("the calendar's days off on the user's row", () => {
  it("a mark opens the list; Add is confirmed, naming the sprint and its days", async () => {
    const calendar = render();
    await act(() => userEvent.click(mark()!));
    await press("Add…");
    expect(document.body.textContent).toContain("Sprint 45Jan 22, Jan 25");
    expect(calendar.onAdd).not.toHaveBeenCalled();
    await press("Add 2 days off");
    expect(calendar.onAdd).toHaveBeenCalledWith(difference);
  });

  it("opens with the focus on the list, not on Ignore: a second Enter hides nothing", async () => {
    const calendar = render();
    await act(async () => button("2 possible days off in your calendar")!.focus());
    await act(() => userEvent.keyboard("{Enter}"));
    await vi.waitFor(() => expect(document.activeElement?.getAttribute("role")).toBe("dialog"));
    await act(() => userEvent.keyboard("{Enter}"));
    expect(calendar.onIgnore).not.toHaveBeenCalled();
  });

  it("Ignore gives the range's days", async () => {
    const calendar = render();
    await press("2 possible days off in your calendar");
    await press("Ignore");
    expect(calendar.onIgnore).toHaveBeenCalledWith(difference.days);
  });

  it("locked, the mark stays and Add is disabled", async () => {
    render(true);
    expect(mark()).not.toBeNull();
    await press("2 possible days off in your calendar");
    await vi.waitFor(() => expect(button("Add…")?.disabled).toBe(true));
  });
});
