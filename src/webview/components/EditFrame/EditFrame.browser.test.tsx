import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { cdp } from "vitest/browser";
import "../../tailwind.css";
import "../../tokens.css";
import { CapacityFooter } from "../CapacityFooter/CapacityFooter.tsx";
import { EditingLine } from "../EditingLine/EditingLine.tsx";
import { EditFrame } from "./EditFrame.tsx";

// 059 FR-004, FR-017: the frame and the footer line, in a real browser (transitions need CSS).
let root: Root | undefined;
let el: HTMLDivElement;

const draw = async (editing: boolean) => {
  if (!root) {
    el = document.createElement("div");
    el.style.cssText = "position:relative;width:700px";
    document.body.append(el);
    root = createRoot(el);
  }
  await act(async () =>
    root!.render(
      <>
        <CapacityFooter upToDate editing={editing} line={<EditingLine minutes={4} />} />
        <EditFrame editing={editing} />
      </>,
    ),
  );
};
const reduce = (value: "reduce" | "no-preference") =>
  cdp().send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value }],
  });
const frame = () => el.querySelector<HTMLElement>("[data-editing]")!;
const [sides, top] = [() => frame().children[0]!, () => frame().children[1]!];
const layers = () => [...el.querySelectorAll<HTMLElement>("[data-shown]")];
const settle = () => Promise.all(document.getAnimations().map((a) => a.finished));
const look = () => ({
  sides: getComputedStyle(sides()).opacity,
  top: getComputedStyle(top()).opacity,
  scale: getComputedStyle(top()).transform,
  layers: layers().map((l) => getComputedStyle(l).opacity),
  inert: layers().map((l) => l.inert),
  footer: el.querySelector("footer")!.getBoundingClientRect().height,
});
const locked = { sides: "0", top: "0", scale: "matrix(0, 0, 0, 1, 0, 0)", layers: ["1", "0"] };
const edited = { sides: "1", top: "1", scale: "matrix(1, 0, 0, 1, 0, 0)", layers: ["0", "1"] };

afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
  el.remove();
  await cdp().send("Emulation.setEmulatedMedia", { features: [] });
});

describe("edit mode transition", () => {
  it("settles in both modes, takes no clicks and keeps the footer's size", async () => {
    await reduce("no-preference");
    await draw(false);
    const before = look();
    expect(before).toMatchObject({ ...locked, inert: [false, true] });
    expect(getComputedStyle(frame()).pointerEvents).toBe("none");

    await draw(true);
    expect(document.getAnimations().length).toBeGreaterThan(0);
    const ends = document.getAnimations().map((a) => Number(a.effect!.getComputedTiming().endTime));
    expect(Math.max(...ends)).toBeLessThan(500);
    await settle();
    expect(look()).toMatchObject({ ...edited, inert: [true, false], footer: before.footer });

    await draw(false);
    await settle();
    expect(look()).toEqual(before);
  });

  it("is instant with reduced motion", async () => {
    await reduce("reduce");
    await draw(false);
    await draw(true);
    expect(look()).toMatchObject(edited);
    expect(document.getAnimations()).toHaveLength(0);
    await draw(false);
    expect(look()).toMatchObject(locked);
  });
});
