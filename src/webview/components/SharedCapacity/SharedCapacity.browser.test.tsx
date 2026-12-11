import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import type { Day } from "../../../core/planner/dates.ts";
import { buildSharedModel } from "../../planner/sharedBoard.ts";
import {
  SHARED_ACTIVITIES,
  SHARED_DATA,
  SHARED_NAMES,
  SHARED_RELEASE_END,
  SHARED_TODAY,
} from "../../planner/sharedFixtures.ts";
import { SharedCapacity, type BarEdits } from "./SharedCapacity.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  host = undefined;
});

const model = buildSharedModel({
  data: SHARED_DATA,
  today: SHARED_TODAY as Day,
  releaseEnd: SHARED_RELEASE_END as Day,
  names: SHARED_NAMES,
  activities: SHARED_ACTIVITIES,
});

function render(repeatModifier?: "ctrl" | "alt" | "shift") {
  const bars: BarEdits = {
    step: vi.fn(),
    remove: vi.fn(),
    drag: vi.fn((_b, _l, _r, n) => n),
    set: vi.fn(),
    preview: vi.fn(() => ({ targets: [], skipped: [] })),
  };
  host = document.createElement("div");
  host.style.width = "920px";
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <SharedCapacity
        model={repeatModifier ? { ...model, repeatModifier } : model}
        bars={bars}
        initialOpen={["u2"]}
      />,
    ),
  );
  return bars;
}

const bar = (): HTMLElement =>
  host!.querySelector<HTMLElement>('[data-bar][data-person="u2"][data-team="a"][data-writable]')!;

describe("edits on a bar", () => {
  it("the wheel on an activity steps it by a notch", () => {
    const bars = render();
    const part = bar().querySelector<HTMLElement>("[data-activity]")!;
    act(() => {
      part.dispatchEvent(
        new WheelEvent("wheel", { deltaY: -100, bubbles: true, cancelable: true }),
      );
    });
    expect(bars.step).toHaveBeenCalledWith(
      expect.objectContaining({ personId: "u2", teamId: "a" }),
      part.dataset["activity"],
      1,
      undefined,
    );
  });

  it("a pinch over a bar never edits", () => {
    const bars = render();
    const part = bar().querySelector<HTMLElement>("[data-activity]")!;
    act(() => {
      part.dispatchEvent(
        new WheelEvent("wheel", { deltaY: -2.5, ctrlKey: true, bubbles: true, cancelable: true }),
      );
    });
    expect(bars.step).not.toHaveBeenCalled();
  });

  it("Ctrl + wheel repeats on the day under the pointer and never zooms", () => {
    const bars = render();
    const part = bar().querySelector<HTMLElement>("[data-activity]")!;
    const e = new WheelEvent("wheel", {
      deltaY: -100,
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      part.dispatchEvent(e);
    });
    expect(e.defaultPrevented).toBe(true);
    expect(bars.step).toHaveBeenCalledWith(
      expect.objectContaining({ personId: "u2", teamId: "a" }),
      part.dataset["activity"],
      1,
      expect.any(Number),
    );
  });

  it("with Alt as the key, Ctrl + wheel does not edit but still never zooms", () => {
    const bars = render("alt");
    const part = bar().querySelector<HTMLElement>("[data-activity]")!;
    const e = new WheelEvent("wheel", {
      deltaY: -100,
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      part.dispatchEvent(e);
    });
    expect(e.defaultPrevented).toBe(true);
    expect(bars.step).not.toHaveBeenCalled();
  });

  it("with Shift as the key, Shift + wheel over a bar edits and does not pan", () => {
    const bars = render("shift");
    const part = bar().querySelector<HTMLElement>("[data-activity]")!;
    const e = new WheelEvent("wheel", {
      deltaX: -100,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      part.dispatchEvent(e);
    });
    expect(e.defaultPrevented).toBe(true);
    expect(bars.step).toHaveBeenCalledWith(
      expect.anything(),
      part.dataset["activity"],
      1,
      expect.any(Number),
    );
  });

  it("dragging a boundary moves steps; the arrow keys move one", async () => {
    const bars = render();
    const handle = bar().querySelector<HTMLElement>("[data-boundary]")!;
    handle.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(bars.drag).toHaveBeenCalledWith(
      expect.objectContaining({ personId: "u2" }),
      handle.dataset["before"],
      handle.dataset["after"],
      1,
      undefined,
    );
    const target = bar().querySelector<HTMLElement>('[data-activity="Analysis"]')!;
    await userEvent.dragAndDrop(handle, target);
    expect(vi.mocked(bars.drag).mock.calls.length).toBeGreaterThan(1);
  });

  it("Delete removes the picked activity", async () => {
    const bars = render();
    bar().focus();
    await userEvent.keyboard("{ArrowRight}{Delete}");
    expect(bars.remove).toHaveBeenCalled();
  });
});

describe("the target line (FR-002)", () => {
  for (const target of [8, 6]) {
    it(`a stack of exactly ${String(target)} h reaches the dashed line`, () => {
      // Every day of every person totals the target, in one activity.
      const scaled = {
        ...model,
        dailyTarget: target,
        people: model.people.map((p) => ({
          ...p,
          days: p.days.map((b) => ({
            ...b,
            segments: [{ key: b.segments[0]?.key ?? "", hours: target }],
            total: target,
          })),
        })),
      };
      host = document.createElement("div");
      host.style.width = "920px";
      document.body.append(host);
      root = createRoot(host);
      act(() => root!.render(<SharedCapacity model={scaled} />));
      const header = host.querySelector("[data-dy]")!;
      const stack = header.querySelector("[data-day]")!.firstElementChild!.getBoundingClientRect();
      const line = header.querySelector("[aria-hidden]")!.getBoundingClientRect();
      expect(Math.abs(stack.top - line.top)).toBeLessThanOrEqual(1);
    });
  }
});

describe("over and under the target", () => {
  it("the red excess rises above the line and the amber gap ends on it", () => {
    const day = (total: number) => ({
      day: 0,
      label: "",
      segments: [{ key: "", hours: total }],
      total,
      card: [],
    });
    const people = model.people.slice(0, 1).map((p) => ({
      ...p,
      days: [day(10), day(6)].map((b, i) => ({ ...b, day: model.from + i })),
    }));
    host = document.createElement("div");
    host.style.width = "920px";
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<SharedCapacity model={{ ...model, people, dailyTarget: 8 }} />));
    const header = host.querySelector("[data-dy]")!;
    const line = header.querySelector("[aria-hidden]")!.getBoundingClientRect();
    const [over, under] = [...header.querySelectorAll("[data-day]")];
    const excess = over!.querySelector<HTMLElement>('[class*="excess"]')!.getBoundingClientRect();
    expect(excess.bottom).toBeLessThanOrEqual(line.top + 4);
    expect(excess.top).toBeLessThan(line.top);
    const gap = under!.querySelector<HTMLElement>('[class*="gap"]')!.getBoundingClientRect();
    expect(Math.abs(gap.top - line.top)).toBeLessThanOrEqual(2);
  });
});

describe("fit at the default width", () => {
  const draw = (width: number, open: string[] = []) => {
    host = document.createElement("div");
    host.style.width = `${String(width)}px`;
    document.body.append(host);
    root = createRoot(host);
    const withPart = {
      ...model,
      people: model.people.map((p) => ({
        ...p,
        lanes: p.lanes.map((l) => ({
          ...l,
          part: l.part && { ...l.part, notIn: "not in Iteration 14–15" },
        })),
      })),
    };
    act(() => root!.render(<SharedCapacity model={withPart} initialOpen={open} />));
  };

  it("the legend wraps inside a 640 px panel", () => {
    draw(640);
    const legend = host!.querySelector<HTMLElement>('[aria-label="Legend"]')!;
    expect(legend.getBoundingClientRect().right).toBeLessThanOrEqual(
      host!.getBoundingClientRect().right,
    );
    expect(legend.scrollWidth).toBeLessThanOrEqual(legend.clientWidth);
  });

  it("the over and under counts and a lane's label are read in full", () => {
    draw(920, ["u2"]);
    const clipped = [
      ...host!.querySelectorAll<HTMLElement>("small, [class*=laneName], [class*=notIn]"),
    ].filter((el) => el.scrollWidth > el.clientWidth);
    expect(clipped.map((el) => el.textContent)).toEqual([]);
  });
});

describe("the exact-hours card (FR-008)", () => {
  it("the button opens it; typing, adding and removing an activity, Save writes the whole list", async () => {
    const bars = render();
    const button = bar().querySelector<HTMLButtonElement>("button[aria-label^='Exact hours']")!;
    act(() => button.click());
    const card = host!.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(card).not.toBeNull();
    expect(card.querySelectorAll('[aria-label="Days of the sprint"] > *').length).toBeGreaterThan(
      0,
    );
    const first = card.querySelector<HTMLInputElement>("input")!;
    await userEvent.fill(first, "4");
    const select = card.querySelector<HTMLSelectElement>('select[aria-label="Add activity"]')!;
    await userEvent.selectOptions(select, select.options[1]!.value);
    const remove = card.querySelector<HTMLButtonElement>('button[aria-label^="Remove"]')!;
    const removed = remove.getAttribute("aria-label")!.replace("Remove ", "");
    act(() => remove.click());
    const save = [...card.querySelectorAll("button")].find((b) => b.textContent === "Save")!;
    act(() => save.click());
    expect(bars.set).toHaveBeenCalledTimes(1);
    const hours = vi.mocked(bars.set!).mock.calls[0]![1];
    expect(Object.keys(hours)).not.toContain(removed);
    expect(host!.querySelector('[role="dialog"]')).toBeNull();
  });

  it("Cancel closes it without writing", () => {
    const bars = render();
    act(() => bar().querySelector<HTMLButtonElement>("button[aria-label^='Exact hours']")!.click());
    const cancel = [...host!.querySelectorAll("button")].find((b) => b.textContent === "Cancel")!;
    act(() => cancel.click());
    expect(bars.set).not.toHaveBeenCalled();
    expect(host!.querySelector('[role="dialog"]')).toBeNull();
  });
});
