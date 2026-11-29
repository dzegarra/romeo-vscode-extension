import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import type { Axis, AxisDay, OffPerson } from "../../../core/timeline/types.ts";
import { AvatarProvider, createAvatarStore } from "../../avatars.tsx";
import "../../tokens.css";
import { TimelineAxis } from "./TimelineAxis.tsx";

// 016 T031: on the axis the avatars overlap by 2 px; a photo must never cover the next avatar's
// initials or the "+N" (a positioned photo paints over a later box that is not positioned).
// A valid 1x1 PNG: the page only takes real images.
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEBgIApD5fRAAAAABJRU5ErkJggg==";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
let reset: HTMLStyleElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  reset?.remove();
  root = host = reset = undefined;
});

const day = (off: OffPerson[]): AxisDay => ({
  date: "2026-11-18",
  label: "We 18",
  weekStart: false,
  today: false,
  before: false,
  after: false,
  gap: false,
  startMs: 0,
  endMs: 86_400_000,
  off,
});
const axis: Axis = { days: [day([])], brackets: [], before: 0, after: 0, weekends: false };

async function draw(people: OffPerson[]) {
  const store = createAvatarStore(() => undefined);
  store.receive({
    type: "avatars",
    full: true,
    me: "me-key",
    photos: { k1: PNG, k2: PNG, k3: PNG, "me-key": PNG },
  });
  // The axis lets the pointer through to the cell (its tooltip); the test hits what is drawn.
  reset = document.head.appendChild(document.createElement("style"));
  reset.textContent = "* { pointer-events: auto !important; }";
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const a: Axis = { ...axis, days: [day(people)] };
  await act(async () =>
    root!.render(
      <AvatarProvider store={store}>
        <TimelineAxis axis={a} dayWidth={90} off="team" />
      </AvatarProvider>,
    ),
  );
  return host;
}
const named = (name: string, personKey?: string): OffPerson => ({
  name,
  you: false,
  ...(personKey ? { personKey } : {}),
});
/** What is drawn at 1 px inside the left edge of `el`, which another box overlaps. */
const hitAtLeftEdge = (el: Element): Element | null => {
  const r = el.getBoundingClientRect();
  return document.elementFromPoint(r.left + 1, r.top + r.height / 2);
};

describe("TimelineAxis stacking", () => {
  it("a photo does not cover the initials of the next avatar", async () => {
    const h = await draw([named("Ana Photo", "k1"), named("Bo Initials")]);
    const next = h.querySelector('[data-off-day] [title="Bo Initials"]')!;
    expect(next.getBoundingClientRect().width).toBe(20);
    const hit = hitAtLeftEdge(next);
    expect(hit?.closest('[title="Bo Initials"]')).not.toBeNull();
  });

  it('a photo does not cover the "+N"', async () => {
    const h = await draw([
      named("Ana Photo", "k1"),
      named("Cy Photo", "k2"),
      named("Di Photo", "k3"),
      named("Ed Initials"),
      named("Flo Initials"),
    ]);
    const more = [...h.querySelectorAll("[data-off-day] span")].find(
      (e) => e.textContent === "+2" && e.children.length === 0,
    )!;
    expect(more).toBeDefined();
    expect(hitAtLeftEdge(more)).toBe(more);
  });

  it("the user's amber ring stays on top of the next avatar", async () => {
    const h = await draw([{ name: "You", you: true }, named("Ana Photo", "k1")]);
    const next = h.querySelector('[data-off-day] [title="Ana Photo"]')!;
    const you = h.querySelector("[data-off-day] [role=img]")!.firstElementChild!;
    expect(you.getBoundingClientRect().width).toBe(20);
    expect(you.contains(hitAtLeftEdge(next))).toBe(true);
  });
});
