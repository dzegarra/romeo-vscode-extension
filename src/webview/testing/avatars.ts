import { expect, vi } from "vitest";
import type { Harness } from "./harness.ts";

// Helpers of the pages' avatar tests (016 T022): the host's `avatars` message, the keys the page
// asked for, the avatar boxes and the checks that a photo moves nothing.

/** A small valid PNG data URI of one colour, made in the browser: no file, no network. */
function png(colour: string): string {
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 8;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, 8, 8);
  return canvas.toDataURL("image/png");
}
export const PHOTO_A = png("#c0392b");
export const PHOTO_B = png("#2980b9");
/** Passes the page's `data:image` check but cannot be drawn: the image fires `error`. */
export const BROKEN = "data:image/png;base64,AAAA";

/** The host's answer: the photos by key (null: none), `me` and the flags. */
export function sendAvatars(
  h: Harness,
  photos: Record<string, string | null>,
  extra: { me?: string; full?: boolean; enabled?: boolean } = {},
): void {
  h.send({ type: "avatars", enabled: true, photos, ...extra });
}

/** The keys of every `avatarsWanted` the page posted so far, in order. */
export function wantedKeys(h: Harness): string[] {
  return h.posted.flatMap((m) =>
    (m as { type?: string }).type === "avatarsWanted" ? (m as { keys: string[] }).keys : [],
  );
}
/** The number of `avatarsWanted` messages so far. */
export const wantedCount = (h: Harness): number =>
  h.posted.filter((m) => (m as { type?: string }).type === "avatarsWanted").length;

/** The avatar boxes of a person (the "Assigned to" ones), in document order. */
export function boxes(root: ParentNode, name?: string): HTMLElement[] {
  const all = [...root.querySelectorAll<HTMLElement>('[role="img"][aria-label^="Assigned to"]')];
  return name === undefined
    ? all
    : all.filter((b) => b.getAttribute("aria-label") === `Assigned to ${name}`);
}
export const photoOf = (box: Element): string | null =>
  box.querySelector("img")?.getAttribute("src") ?? null;
/** What an avatar box shows when it has no photo: its initials. */
export const lettersOf = (box: Element): string => (box.textContent ?? "").trim();

/** Waits until the box's photo is decoded (`complete` with a width). */
export async function photoDrawn(box: Element): Promise<void> {
  await vi.waitFor(() => {
    const img = box.querySelector("img");
    expect(img).not.toBeNull();
    expect(img!.complete && img!.naturalWidth > 0).toBe(true);
  });
}
/** Waits until a photo that cannot be drawn is hidden in the box: its initials stay. */
export async function photoGone(box: Element): Promise<void> {
  await vi.waitFor(() => {
    const img = box.querySelector("img");
    expect(img === null || getComputedStyle(img).display === "none").toBe(true);
  });
  expect(lettersOf(box)).not.toBe("");
}

const r = (el: Element): number[] => {
  const b = el.getBoundingClientRect();
  return [b.x, b.y, b.width, b.height].map((n) => Math.round(n * 100) / 100);
};
/** The rectangles of the given elements, to compare before and after a photo arrives. */
export const rects = (els: Iterable<Element>): number[][] => [...els].map(r);

/** The nearest ancestor that scrolls, or the document's scrolling element. */
export function scroller(el: Element): Element {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement ?? document.documentElement;
}
