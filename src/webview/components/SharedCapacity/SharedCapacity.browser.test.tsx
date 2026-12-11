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

function render() {
  const bars: BarEdits = { step: vi.fn(), remove: vi.fn(), drag: vi.fn((_b, _l, _r, n) => n) };
  host = document.createElement("div");
  host.style.width = "920px";
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<SharedCapacity model={model} bars={bars} initialOpen={["u2"]} />));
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
