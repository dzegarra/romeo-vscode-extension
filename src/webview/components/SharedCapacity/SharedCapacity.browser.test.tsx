import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import type { Day } from "../../../core/planner/dates.ts";
import { measureRenders, takeRenderCounts } from "../../pageStore.ts";
import { capacityUi } from "../../planner/capacityUiStore.ts";
import { buildSharedModel } from "../../planner/sharedBoard.ts";
import {
  SHARED_ACTIVITIES,
  SHARED_DATA,
  SHARED_KANBAN,
  SHARED_NAMES,
  SHARED_RELEASE_END,
  SHARED_TODAY,
  withHours,
} from "../../planner/sharedFixtures.ts";
import { SharedCapacity } from "./SharedCapacity.tsx";
import { SharedCapacityLegend } from "./SharedCapacityLegend.tsx";
import type { BarEdits } from "./shared.ts";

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

const onLeave = vi.fn();

function render(repeatModifier?: "ctrl" | "alt" | "shift") {
  onLeave.mockClear();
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
        onLeave={onLeave}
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
    const target = bar().querySelector<HTMLElement>('[data-activity="Development"]')!;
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

describe("folded people", () => {
  it("are 60 px tall and a 4 px groove, the two lines of the cell inside", () => {
    render();
    const folded = [
      ...host!.querySelectorAll<HTMLElement>('[data-section-header="column"]'),
    ].filter((el) => el.querySelector("[data-fold]")!.getAttribute("aria-expanded") === "false");
    expect(folded.length).toBeGreaterThan(0);
    for (const el of folded) {
      expect(el.getBoundingClientRect().height).toBe(64);
      const cell = el.querySelector<HTMLElement>("[data-section-cell]")!;
      expect(cell.scrollHeight).toBeLessThanOrEqual(cell.clientHeight);
      const off = cell.querySelector<HTMLElement>('[aria-label="Days off…"]')!;
      expect(off.getBoundingClientRect().right).toBeLessThanOrEqual(
        cell.getBoundingClientRect().right,
      );
    }
  });
});

describe("a folded person's name", () => {
  it("takes the free room of its line, however wide the team badges under it are", () => {
    host = document.createElement("div");
    host.style.width = "920px";
    document.body.append(host);
    root = createRoot(host);
    const people = model.people.map((p) => ({
      ...p,
      name: "Krzysztof Kaczmarek",
      teams: ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta"],
    }));
    act(() => root!.render(<SharedCapacity model={{ ...model, people }} />));
    const cell = host.querySelector<HTMLElement>("[data-section-cell]")!;
    const name = cell.querySelector<HTMLElement>("[data-fold] > :last-child")!;
    expect(name.textContent).toBe("Krzysztof Kaczmarek");
    expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth);
    // The daily target is the project's, not the person's: the dashed line shows it.
    expect(cell.textContent).not.toContain("a day");
  });
});

describe("the header follows the hours typed on a bar (056/FR-005)", () => {
  it("only that person's day bars change, before anything is written", () => {
    render();
    const column = (person: string): HTMLElement =>
      host!.querySelector<HTMLElement>(`i[data-day][data-person="${person}"]`)!;
    const height = (el: HTMLElement): string =>
      el.querySelector<HTMLElement>("span")!.style.getPropertyValue("--t");
    const other = [...host!.querySelectorAll<HTMLElement>("i[data-day][data-person]")].find(
      (el) => el.dataset["person"] !== "u2",
    );
    const lane = model.people.find((p) => p.id === "u2")!.lanes[0]!;
    const sprint = lane.bars.find((b) => b.total > 0)!;
    const day = model.people.find((p) => p.id === "u2")!.days.find((d) => d.day >= sprint.start)!;
    const col = host!.querySelector<HTMLElement>(
      `i[data-day="${String(day.day)}"][data-person="u2"]`,
    )!;
    const before = height(col);
    const otherBefore = other ? height(other) : undefined;
    act(() =>
      capacityUi.getState().setPending({
        u2: { [`${sprint.teamId}/${sprint.sprintId}`]: { "": sprint.total + 2 } },
      }),
    );
    expect(height(col)).not.toBe(before);
    if (other) expect(height(other)).toBe(otherBefore);
    expect(column("u2")).toBeTruthy();
    act(() => capacityUi.getState().clearPending());
    expect(height(col)).toBe(before);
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
      const line = header.querySelector("i[aria-hidden]")!.getBoundingClientRect();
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
      card: { activities: [], teams: [] },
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
    const line = header.querySelector("i[aria-hidden]")!.getBoundingClientRect();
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
          part: l.part && { ...l.part, teamOff: "Team days off: Dec 24 – 26, Jan 4" },
        })),
      })),
    };
    act(() => root!.render(<SharedCapacity model={withPart} initialOpen={open} />));
  };

  it("the legend is not on the board: the page shows it in a popover", () => {
    draw(640);
    expect(host!.querySelector('[aria-label="Legend"]')).toBeNull();
    act(() => root!.render(<SharedCapacityLegend model={model} />));
    expect(host!.textContent).toContain("Days off");
  });

  it("the over and under counts are read in full", () => {
    draw(920, ["u2"]);
    const clipped = [...host!.querySelectorAll<HTMLElement>("small")].filter(
      (el) => el.scrollWidth > el.clientWidth,
    );
    expect(clipped.map((el) => el.textContent)).toEqual([]);
  });

  it("a lane's note stays on the badge's line, so the lane keeps its height", () => {
    draw(920, ["u2"]);
    const notes = [...host!.querySelectorAll<HTMLElement>("[class*=laneNote]")];
    expect(notes.length).toBeGreaterThan(0);
    const mid = (el: Element): number => {
      const r = el.getBoundingClientRect();
      return r.top + r.height / 2;
    };
    for (const note of notes) {
      expect(Math.abs(mid(note) - mid(note.parentElement!))).toBeLessThan(2);
      expect(note.title).toBe(note.textContent);
    }
  });

  it("a lane's note too long for the column is cut with an ellipsis (060/FR-008)", () => {
    draw(700, ["u2"]);
    const notes = [...host!.querySelectorAll<HTMLElement>("[class*=laneNote]")];
    expect(notes.length).toBeGreaterThan(0);
    for (const note of notes) {
      // The note itself overflows, not what holds it: only then is the ellipsis drawn.
      expect(note.scrollWidth).toBeGreaterThan(note.clientWidth);
      expect(getComputedStyle(note).textOverflow).toBe("ellipsis");
      const line = note.parentElement!;
      expect(note.getBoundingClientRect().right).toBeLessThanOrEqual(
        line.getBoundingClientRect().right + 0.5,
      );
    }
  });

  it("a lane's team badge is drawn whole: the note beside it is cut instead", () => {
    draw(920, ["u2"]);
    const badges = [
      ...host!.querySelectorAll<HTMLElement>('[data-row-label] [role="img"][aria-label^="Team:"]'),
    ];
    expect(badges.length).toBeGreaterThan(0);
    for (const badge of badges) {
      const right = badge.getBoundingClientRect().right;
      for (let el = badge.parentElement!; !("rowLabel" in el.dataset); el = el.parentElement!)
        expect(el.getBoundingClientRect().right).toBeGreaterThanOrEqual(right - 0.1);
    }
  });
});

describe("Set capacity… on a sprint the person skips (FR-018)", () => {
  it("is a quiet link; saving joins the person in that sprint only, with the capacity in the same edit", async () => {
    const onJoin = vi.fn();
    const bars: BarEdits = {
      step: vi.fn(),
      remove: vi.fn(),
      drag: vi.fn(),
      set: vi.fn(),
      preview: vi.fn(() => ({ targets: [], skipped: [] })),
    };
    host = document.createElement("div");
    host.style.width = "920px";
    document.body.append(host);
    root = createRoot(host);
    act(() =>
      root!.render(
        <SharedCapacity model={model} bars={bars} initialOpen={["u3"]} onJoin={onJoin} />,
      ),
    );
    const skipped = host.querySelector<HTMLElement>('[title="Sprint 45 · not taking part"]')!;
    const link = skipped.querySelector<HTMLElement>('[role="button"]')!;
    expect(link.textContent).toBe("Set capacity…");
    expect(getComputedStyle(link).cursor).toBe("pointer");
    expect(skipped.querySelector("button")).toBeNull();
    act(() => link.click());
    const card = document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(card.textContent).not.toContain("Remove user");
    await userEvent.fill(card.querySelector<HTMLInputElement>("input")!, "2");
    act(() => [...card.querySelectorAll("button")].find((b) => b.textContent === "Save")!.click());
    expect(onJoin).toHaveBeenCalledWith(
      { personId: "u3", teamId: "a", fromSprintId: "45", onlyThis: true },
      expect.any(Object),
    );
    // A separate hours write would race the join and write nothing.
    expect(bars.set).not.toHaveBeenCalled();
  });

  it("the card starts from the previous sprint's hours; Save writes them as they are", () => {
    const onJoin = vi.fn();
    const bars: BarEdits = {
      step: vi.fn(),
      remove: vi.fn(),
      drag: vi.fn(),
      set: vi.fn(),
      preview: vi.fn(() => ({ targets: [], skipped: [] })),
    };
    host = document.createElement("div");
    host.style.width = "920px";
    document.body.append(host);
    root = createRoot(host);
    act(() =>
      root!.render(
        <SharedCapacity model={model} bars={bars} initialOpen={["u3"]} onJoin={onJoin} />,
      ),
    );
    const skipped = host.querySelector<HTMLElement>('[title="Sprint 45 · not taking part"]')!;
    act(() => skipped.querySelector<HTMLElement>('[role="button"]')!.click());
    const card = document.querySelector<HTMLElement>('[role="dialog"]')!;
    // Sprint 44 had Development 4 h.
    const values = [...card.querySelectorAll("input")].map((i) => i.value).filter((v) => v);
    expect(values).toEqual(["4"]);
    act(() => [...card.querySelectorAll("button")].find((b) => b.textContent === "Save")!.click());
    expect(onJoin).toHaveBeenCalledWith(expect.any(Object), { Development: 4 });
  });
});

describe("a click on a bar opens its card (051/FR-018)", () => {
  const cards = (): number => document.querySelectorAll('[role="dialog"]').length;
  const press = (el: Element, x: number): void => {
    el.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, button: 0, clientX: x, clientY: 5 }),
    );
  };
  const click = (el: Element, x: number): void => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: x, clientY: 5 }));
  };

  it("a click opens the card and there is no hover button", () => {
    render();
    expect(bar().querySelector("button")).toBeNull();
    const part = bar().querySelector("[data-activity]")!;
    act(() => {
      press(part, 100);
      click(part, 101);
    });
    expect(cards()).toBe(1);
  });
  it("a press that moves 3 px or more opens nothing", () => {
    render();
    const part = bar().querySelector("[data-activity]")!;
    act(() => {
      press(part, 100);
      click(part, 104);
    });
    expect(cards()).toBe(0);
  });
  it("a press and release on a handle opens nothing", () => {
    render();
    const handle = bar().querySelector("[data-boundary]")!;
    act(() => {
      click(handle, 100);
    });
    expect(cards()).toBe(0);
  });
  it("Enter on the focused bar opens it", () => {
    render();
    act(() => {
      bar().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(cards()).toBe(1);
  });
  it("a locked bar opens nothing and keeps its colour", () => {
    render();
    act(() =>
      root!.render(
        <SharedCapacity
          model={model}
          bars={{ step: vi.fn(), remove: vi.fn(), drag: vi.fn(() => 0), set: vi.fn() }}
          initialOpen={["u2"]}
          readOnly
        />,
      ),
    );
    const locked = host!.querySelector<HTMLElement>('[data-bar][data-person="u2"][data-team="a"]')!;
    expect(locked.hasAttribute("data-writable")).toBe(false);
    act(() => click(locked.querySelector("[data-activity]")!, 0));
    expect(cards()).toBe(0);
    expect(locked.querySelector("[data-boundary]")).toBeNull();
  });
});

describe("the exact-hours card (FR-008)", () => {
  const open = (): HTMLElement => {
    act(() => bar().querySelector<HTMLElement>("[data-activity]")!.click());
    return document.querySelector<HTMLElement>('[role="dialog"]')!;
  };
  const button = (card: HTMLElement, name: string): HTMLButtonElement =>
    [...card.querySelectorAll("button")].find((b) => b.textContent === name)!;

  it("typing adds an activity, clearing removes one, Save holds the whole list", async () => {
    const bars = render();
    const card = open();
    expect(card).not.toBeNull();
    expect(card.querySelector('select[aria-label="Add activity"]')).toBeNull();
    expect(card.querySelector('button[aria-label^="Remove"]')).toBeNull();
    const inputs = [...card.querySelectorAll<HTMLInputElement>("input")];
    const filled = inputs.find((i) => i.value !== "")!;
    const empty = inputs.find((i) => i.value === "")!;
    expect(empty.placeholder).toBe("–");
    await userEvent.fill(empty, "2");
    expect(empty.hasAttribute("data-edited")).toBe(true);
    expect(card.textContent).toContain("was none");
    await userEvent.fill(filled, "");
    act(() => button(card, "Save").click());
    expect(bars.set).toHaveBeenCalledTimes(1);
    const hours = vi.mocked(bars.set!).mock.calls[0]![1];
    expect(hours[empty.getAttribute("aria-label")!]).toBeUndefined();
    expect(Object.values(hours)).toContain(2);
    await expect.poll(() => document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("the fields stay inside the card's padding and clear of the next column", () => {
    render();
    const card = open();
    const pad = parseFloat(getComputedStyle(card).paddingRight);
    const inner = card.clientWidth - pad;
    const labels = [...card.querySelectorAll<HTMLElement>("label")];
    expect(labels.length).toBeGreaterThan(1);
    for (const label of labels) {
      expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth);
      const name = label.querySelector<HTMLElement>("span")!;
      expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth || name.scrollWidth);
      expect(label.offsetLeft + label.offsetWidth).toBeLessThanOrEqual(inner + 1);
    }
  });

  it("invalid text is flagged and blocks Save; Cancel closes without a change", async () => {
    const bars = render();
    const card = open();
    const input = card.querySelector<HTMLInputElement>("input")!;
    await userEvent.fill(input, "abc");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(card.textContent).toContain("Type a number from 0 to 24.");
    expect(button(card, "Save").disabled).toBe(true);
    act(() => button(card, "Cancel").click());
    expect(bars.set).not.toHaveBeenCalled();
    await expect.poll(() => document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("Remove user takes the person out of this sprint only, with an explanation on hover", async () => {
    const bars = render();
    const card = open();
    const remove = button(card, "Remove user");
    expect(remove.closest("[title]")?.getAttribute("title")).toContain("only");
    act(() => remove.click());
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(onLeave.mock.calls[0]![0]).toMatchObject({ personId: "u2", onlyThis: true });
    expect(bars.set).not.toHaveBeenCalled();
    await expect.poll(() => document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("Esc closes it without writing", async () => {
    const bars = render();
    const card = open();
    act(() => {
      card
        .querySelector("input")!
        .dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(bars.set).not.toHaveBeenCalled();
    await expect.poll(() => document.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe("the days-off editor", () => {
  it("moving over it or pressing arrows in it opens no day card", () => {
    host = document.createElement("div");
    host.style.width = "920px";
    document.body.append(host);
    root = createRoot(host);
    act(() =>
      root!.render(<SharedCapacity model={model} initialBand={{ personId: "you", index: 0 }} />),
    );
    const editor = document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(editor).not.toBeNull();
    const input = editor.querySelector<HTMLInputElement>("input")!;
    const r = input.getBoundingClientRect();
    act(() => {
      input.dispatchEvent(
        new PointerEvent("pointermove", { bubbles: true, clientX: r.left + 5, clientY: r.top + 5 }),
      );
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(document.querySelector('[role="status"][data-slot="popover-content"]')).toBeNull();
  });
});

describe("the day card", () => {
  const card = () =>
    document.querySelector<HTMLElement>('[role="status"][data-slot="popover-content"]');

  it("is drawn over the rows below, and closes when the pointer leaves the strip", async () => {
    render();
    const strip = host!.querySelector<HTMLElement>("[data-dy]")!;
    const at = strip.getBoundingClientRect();
    const move = { bubbles: true, clientX: at.left + 30, clientY: at.top + 30 };
    act(() => void strip.dispatchEvent(new PointerEvent("pointermove", move)));
    // Placed under the strip a moment after it mounts.
    await expect.poll(() => card()?.getBoundingClientRect().top).toBeGreaterThanOrEqual(at.bottom);
    const el = card()!;
    const box = el.getBoundingClientRect();
    // The card lets the pointer through: it takes it here only to ask what is on top.
    el.style.pointerEvents = "auto";
    for (const y of [box.top + 10, box.top + box.height / 2, box.bottom - 10])
      expect(el.contains(document.elementFromPoint(box.left + 20, y))).toBe(true);
    el.style.pointerEvents = "";
    act(
      () =>
        void strip.dispatchEvent(
          new PointerEvent("pointerout", { bubbles: true, relatedTarget: document.body }),
        ),
    );
    await expect.poll(card).toBeNull();
  });
});

describe("the team sprint bar's geometry", () => {
  const small = buildSharedModel({
    data: ["42", "43", "44", "45"].reduce(
      (d, id) => withHours(d, "u2", "a", id, { Development: 0.3, Analysis: 0.2 }),
      SHARED_DATA,
    ),
    today: SHARED_TODAY as Day,
    releaseEnd: SHARED_RELEASE_END as Day,
    names: SHARED_NAMES,
    activities: SHARED_ACTIVITIES,
  });

  function mount(m: typeof model) {
    host = document.createElement("div");
    host.style.width = "920px";
    document.body.append(host);
    root = createRoot(host);
    act(() =>
      root!.render(
        <SharedCapacity
          model={m}
          bars={{
            step: vi.fn(),
            remove: vi.fn(),
            drag: vi.fn(),
            set: vi.fn(),
            preview: vi.fn(() => ({ targets: [], skipped: [] })),
          }}
          initialOpen={["u2"]}
        />,
      ),
    );
  }

  it("segments of a bar with under one hour fill it in proportion", () => {
    mount(small);
    const b = bar();
    const [a, c] = [...b.querySelectorAll<HTMLElement>("[data-activity]")].map((p) =>
      p.getBoundingClientRect(),
    );
    const whole = b.getBoundingClientRect();
    expect(a!.width + c!.width).toBeGreaterThan(whole.width - 4);
    expect(a!.width / c!.width).toBeCloseTo(0.3 / 0.2, 0);
  });

  it("the handle sits on the boundary; the last activity is rounded like the first (051/FR-018)", () => {
    mount(model);
    const b = bar();
    const [p1, p2] = [...b.querySelectorAll<HTMLElement>("[data-activity]")].map((p) =>
      p.getBoundingClientRect(),
    );
    const h = b.querySelector<HTMLElement>("[data-boundary]")!.getBoundingClientRect();
    const boundary = (p1!.right + p2!.left) / 2;
    expect(Math.abs(h.left + h.width / 2 - boundary)).toBeLessThanOrEqual(1.5);
    const parts = [...b.querySelectorAll<HTMLElement>("[data-activity]")];
    expect(getComputedStyle(parts[0]!).borderTopLeftRadius).toBe("4px");
    expect(getComputedStyle(parts[parts.length - 1]!).borderTopRightRadius).toBe("4px");
  });
});

describe("segment labels (FR-003)", () => {
  it('"Dev 4" from 46 px, the number alone from 16 px, nothing below', async () => {
    const { segmentLabel } = await import("./SprintBarView.tsx");
    expect(segmentLabel("Development", 4, 46)).toBe("Dev 4");
    expect(segmentLabel("Development", 4, 45)).toBe("4");
    expect(segmentLabel("Development", 4, 16)).toBe("4");
    expect(segmentLabel("Development", 4, 15)).toBe("");
  });
});

describe("the cards of the board are over the rows below", () => {
  const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
  async function onTop(anchor: HTMLElement): Promise<void> {
    await expect
      .poll(() => dialog()?.getBoundingClientRect().top)
      .toBeGreaterThanOrEqual(anchor.getBoundingClientRect().bottom - 1);
    const box = dialog()!.getBoundingClientRect();
    for (const y of [box.top + 10, box.top + box.height / 2, box.bottom - 10])
      expect(dialog()!.contains(document.elementFromPoint(box.left + 20, y))).toBe(true);
  }

  it("the exact-hours card; a click outside closes it without writing, one on a bar opens that bar's", async () => {
    const bars = render();
    act(() => bar().querySelector<HTMLElement>("[data-activity]")!.click());
    await onTop(bar());
    expect(document.activeElement).toBe(dialog()!.querySelector("input"));
    const title = dialog()!.textContent;
    const other = [
      ...host!.querySelectorAll<HTMLElement>('[data-bar][data-person="u2"][data-writable]'),
    ][1]!;
    const press = (el: Element) =>
      act(async () => {
        const at = { bubbles: true, cancelable: true, button: 0, clientX: 5, clientY: 5 };
        el.dispatchEvent(new PointerEvent("pointerdown", { ...at, pointerType: "mouse" }));
        el.dispatchEvent(new MouseEvent("mousedown", at));
        el.dispatchEvent(new PointerEvent("pointerup", { ...at, pointerType: "mouse" }));
        el.dispatchEvent(new MouseEvent("mouseup", at));
        el.dispatchEvent(new MouseEvent("click", { ...at, detail: 1 }));
      });
    await press(other.querySelector("[data-activity]")!);
    // The first card fades out; only the other bar's stays.
    await expect
      .poll(() =>
        [...document.querySelectorAll('[role="dialog"]')].map((d) => d.textContent === title),
      )
      .toEqual([false]);
    await press(document.body);
    await expect.poll(dialog).toBeNull();
    expect(bars.set).not.toHaveBeenCalled();
  });

  it("the days-off editor", async () => {
    // First, so that there are rows below.
    const person = model.people.find((p) => p.id === "you")!;
    const people = [person, ...model.people.filter((p) => p !== person)];
    const band = person.off.find((o) => o.index !== undefined)!;
    render();
    act(() => root!.unmount());
    root = createRoot(host!);
    act(() =>
      root!.render(
        <SharedCapacity
          model={{ ...model, people }}
          initialBand={{ personId: person.id, index: band.index! }}
        />,
      ),
    );
    await onTop(host!.querySelector<HTMLElement>("[data-dy]")!);
  });

  it("the reason of a write that is not saved, with Retry", async () => {
    const onRetryWrite = vi.fn();
    render();
    act(() =>
      root!.render(
        <SharedCapacity
          model={model}
          initialOpen={["u2"]}
          writeStates={{ "u2|a|44": { state: "notSaved", message: "503" } }}
          onRetryWrite={onRetryWrite}
        />,
      ),
    );
    const mark = host!.querySelector<HTMLElement>('button[aria-label="Not saved"]')!;
    mark.scrollIntoView({ block: "nearest", inline: "center" });
    act(() => {
      mark.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
    });
    await onTop(mark);
    expect(dialog()!.textContent).toContain("503");
    act(() => dialog()!.querySelector("button")!.click());
    expect(onRetryWrite).toHaveBeenCalledTimes(1);
  });
});

describe("the cards enter and leave with the popover's transition", () => {
  const popup = () => document.querySelector<HTMLElement>('[data-slot="popover-content"]');
  /** Whether the popup was seen part way: neither invisible nor fully drawn. */
  async function fades(): Promise<boolean> {
    for (let i = 0; i < 60; i++) {
      await new Promise(requestAnimationFrame);
      const el = popup();
      const o = el ? Number(getComputedStyle(el).opacity) : 0;
      if (o > 0 && o < 1) return true;
    }
    return false;
  }
  const settled = () => expect.poll(() => popup() && getComputedStyle(popup()!).opacity).toBe("1");

  it("the exact-hours card", async () => {
    render();
    act(() => bar().querySelector<HTMLElement>("[data-activity]")!.click());
    expect(await fades()).toBe(true);
    await settled();
    act(() =>
      [...popup()!.querySelectorAll("button")].find((b) => b.textContent === "Cancel")!.click(),
    );
    expect(await fades()).toBe(true);
    await expect.poll(popup).toBeNull();
  });

  it("the day card, from its first hover", async () => {
    render();
    const strip = host!.querySelector<HTMLElement>("[data-dy]")!;
    const at = strip.getBoundingClientRect();
    const move = { bubbles: true, clientX: at.left + 30, clientY: at.top + 30 };
    act(() => void strip.dispatchEvent(new PointerEvent("pointermove", move)));
    expect(await fades()).toBe(true);
    await settled();
    act(
      () =>
        void strip.dispatchEvent(
          new PointerEvent("pointerout", { bubbles: true, relatedTarget: document.body }),
        ),
    );
    expect(await fades()).toBe(true);
    await expect.poll(popup).toBeNull();
  });
});

describe("the pinned column's resize handle", () => {
  it("sits on the right edge of the section and label columns", () => {
    render();
    const handle = host!.querySelector('[role="separator"]')!.getBoundingClientRect();
    const label = host!.querySelector("[data-row-label]")!.getBoundingClientRect();
    expect(Math.abs(handle.left + handle.width / 2 - label.right)).toBeLessThanOrEqual(1);
  });
});

describe("compact density", () => {
  it("a person's day bars are 36 px, folded on one line, team rows stay 28, nothing overflows", async () => {
    host = document.createElement("div");
    host.style.width = "700px";
    document.body.append(host);
    root = createRoot(host);
    capacityUi.getState().setPeople([]);
    act(() =>
      root!.render(
        <SharedCapacity
          model={model}
          density="compact"
          initialOpen={["u2"]}
          corner={<b>corner</b>}
          labelWidth={312}
        />,
      ),
    );
    expect(host.textContent).toContain("corner");
    const sections = [...host.querySelectorAll<HTMLElement>('[data-section-header="column"]')];
    const folded = sections.filter((el) => el.querySelector('[data-fold][aria-expanded="false"]'));
    expect(folded.length).toBeGreaterThan(0);
    for (const section of folded) {
      // The row and the groove under it.
      expect(section.getBoundingClientRect().height).toBe(40);
      const cell = section.querySelector<HTMLElement>("[data-section-cell]")!;
      expect(cell.querySelector('[aria-label="Days off…"]')).toBeNull();
      expect(cell.textContent).not.toContain("a day");
      const box = cell.getBoundingClientRect();
      for (const el of cell.querySelectorAll<HTMLElement>("*")) {
        const part = el.getBoundingClientRect();
        if (part.height === 0) continue;
        expect(part.top).toBeGreaterThanOrEqual(box.top);
        expect(part.bottom).toBeLessThanOrEqual(box.bottom);
      }
    }
    const strips = [...host.querySelectorAll<HTMLElement>("[data-dy]")];
    for (const strip of strips) {
      expect(strip.getBoundingClientRect().height).toBeLessThanOrEqual(36);
      const box = strip.getBoundingClientRect();
      for (const bar of strip.querySelectorAll<HTMLElement>("i[data-day] > span")) {
        expect(bar.getBoundingClientRect().top).toBeGreaterThanOrEqual(box.top);
        expect(bar.getBoundingClientRect().bottom).toBeLessThanOrEqual(box.bottom);
      }
    }
    for (const lane of host.querySelectorAll<HTMLElement>("[data-bar]"))
      expect(lane.parentElement!.parentElement!.getBoundingClientRect().height).toBe(28);
  });
});

describe("the people column's resize", () => {
  it("moves the days and draws no person again", async () => {
    host = document.createElement("div");
    host.style.width = "920px";
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<SharedCapacity model={model} initialOpen={["u2"]} labelWidth={320} />));
    const handle = host.querySelector<HTMLElement>('[role="separator"]')!;
    const strip = host.querySelector<HTMLElement>("[data-dy]")!;
    const from = strip.getBoundingClientRect().left;
    const send = (type: string, clientX: number) =>
      act(async () => {
        handle.dispatchEvent(
          new PointerEvent(type, { clientX, button: 0, pointerId: 1, bubbles: true }),
        );
      });
    // Inherited by every element: a change of it during the drag would restyle the whole board.
    const rootW = () =>
      host!
        .querySelector<HTMLElement>("[data-label-board]")!
        .style.getPropertyValue("--label-width");
    const settled = rootW();
    measureRenders(true);
    try {
      await send("pointerdown", 320);
      for (const x of [330, 345, 360]) await send("pointermove", x);
      expect(takeRenderCounts()).toEqual({});
      expect(rootW()).toBe(settled);
    } finally {
      measureRenders(false);
    }
    expect(strip.getBoundingClientRect().left).toBe(from + 40);
    const during = strip.getBoundingClientRect().left;
    await send("pointerup", 360);
    expect(parseFloat(rootW())).toBe(parseFloat(settled) + 40);
    expect(strip.getBoundingClientRect().left).toBe(during);
  });
});

describe("a bar that began before the view, and someone who is no member (060)", () => {
  const kanban = buildSharedModel({
    data: SHARED_KANBAN,
    today: SHARED_TODAY as Day,
    releaseEnd: SHARED_RELEASE_END as Day,
    names: SHARED_NAMES,
    activities: SHARED_ACTIVITIES,
    work: [{ personId: "u9", team: "Team A" }],
  });
  const PX = 90 / 7;

  function mount() {
    host = document.createElement("div");
    host.style.cssText = "width:600px;overflow:auto";
    document.body.append(host);
    root = createRoot(host);
    const bars: BarEdits = { step: vi.fn(), remove: vi.fn(), drag: vi.fn(() => 0), set: vi.fn() };
    act(() =>
      root!.render(<SharedCapacity model={kanban} bars={bars} initialOpen={["u6", "u7", "u9"]} />),
    );
    return bars;
  }
  const barOf = (person: string): HTMLElement =>
    host!.querySelector<HTMLElement>(`[data-bar][data-person="${person}"]`)!;
  /** The right edge of the pinned people column, on screen. */
  const columnEdge = (person: string): number =>
    barOf(person).parentElement!.previousElementSibling!.getBoundingClientRect().right;

  it("is drawn from the view's first day to its end", () => {
    mount();
    const bar = barOf("u6");
    const days = (Date.UTC(2027, 0, 30) - Date.UTC(2026, 11, 7)) / 86_400_000;
    expect(parseFloat(bar.style.left)).toBeCloseTo(2, 1);
    expect(parseFloat(bar.style.width)).toBeCloseTo(days * PX - 4, 1);
  });

  it.each([
    ["u6", "[data-activity] span"],
    ["u7", "[role=button]"],
  ])("keeps the label of %s beside the people column while scrolling", async (who, sel) => {
    mount();
    const label = (): DOMRect => barOf(who).querySelector(sel)!.getBoundingClientRect();
    const atStart = label();
    expect(atStart.left - columnEdge(who)).toBeGreaterThanOrEqual(0);
    expect(atStart.left - columnEdge(who)).toBeLessThan(24);
    await act(async () => {
      host!.scrollLeft = 200;
    });
    expect(label().left - columnEdge(who)).toBeGreaterThanOrEqual(0);
    expect(label().left - columnEdge(who)).toBeLessThan(24);
  });

  it("opens the exact hours over the drawn bar", () => {
    mount();
    act(() => barOf("u6").click());
    const anchor = barOf("u6").parentElement!.querySelector<HTMLElement>("[class*=anchor]")!;
    expect(parseFloat(anchor.style.left)).toBeCloseTo(0, 1);
  });

  it("keeps the exact-hours card's width: the days of a long sprint scroll inside it", async () => {
    mount();
    act(() => barOf("u6").click());
    const card = document.querySelector<HTMLElement>('[role="dialog"]')!;
    const chart = card.querySelector<HTMLElement>("[class*=dz]")!;
    expect(card.offsetWidth).toBe(400);
    expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth);
    expect(chart.scrollWidth).toBeGreaterThan(chart.clientWidth);
    expect(chart.scrollHeight).toBeLessThanOrEqual(chart.clientHeight);
    const last = [...chart.querySelectorAll<HTMLElement>("[data-day]")].at(-1)!;
    chart.scrollLeft = chart.scrollWidth;
    expect(last.getBoundingClientRect().right).toBeLessThanOrEqual(
      chart.getBoundingClientRect().right,
    );
  });

  it("says who is not a member on the team's lane", () => {
    mount();
    const label = barOf("u9").parentElement!.previousElementSibling!;
    expect(label.textContent).toContain("not a member");
    expect(barOf("u7").parentElement!.previousElementSibling!.textContent).not.toContain(
      "not a member",
    );
  });
});
