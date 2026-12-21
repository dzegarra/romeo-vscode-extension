import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import "../../tailwind.css";
import { HoverPopover, type HoverPopoverProps } from "./Popover.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

const DELAY = 150;
async function render(props: Partial<HoverPopoverProps> = {}, parentClick?: () => void) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <div style={{ padding: 40 }} onClick={parentClick}>
        <button>Before</button>
        <HoverPopover
          label="Card"
          delay={DELAY}
          minWidth={0}
          content={
            <div>
              <p>Card text</p>
              <button>Inside</button>
            </div>
          }
          {...props}
        >
          <span>
            <button>Trigger</button>
          </span>
        </HoverPopover>
        <button>Elsewhere</button>
      </div>,
    ),
  );
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const card = () => document.querySelector<HTMLElement>("[data-hover-popover]");
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === name)!;
const hoverTrigger = () => userEvent.hover(button("Trigger"));
const leaveTrigger = () => userEvent.unhover(button("Trigger"));
/** Keyboard focus on the trigger (a Tab from the button before it). */
async function tabToTrigger() {
  button("Before").focus();
  await userEvent.tab();
  expect(document.activeElement).toBe(button("Trigger"));
}

describe("HoverPopover", () => {
  it("opens after the delay, not before, and takes no focus", async () => {
    await render();
    await hoverTrigger();
    await wait(DELAY / 3);
    expect(card()).toBeNull();
    await wait(DELAY + 400);
    expect(card()?.textContent).toContain("Card text");
    expect(document.querySelector("[role=dialog]")?.getAttribute("aria-label")).toBe("Card");
    expect(card()!.contains(document.activeElement)).toBe(false);
  });

  it("leaving closes it after the grace", async () => {
    await render();
    await hoverTrigger();
    await wait(DELAY + 400);
    expect(card()).not.toBeNull();
    await leaveTrigger();
    await wait(600);
    expect(card()).toBeNull();
  });

  it("the pointer moving into the card keeps it open", async () => {
    await render();
    await hoverTrigger();
    await wait(DELAY + 400);
    await userEvent.hover(button("Inside"));
    await wait(700);
    expect(card()).not.toBeNull();
    await userEvent.unhover(button("Inside"));
    await userEvent.hover(button("Elsewhere"));
    await wait(700);
    expect(card()).toBeNull();
  });

  it("openOnFocus opens on keyboard focus and closes on blur", async () => {
    await render({ openOnFocus: true });
    await tabToTrigger();
    await wait(300);
    expect(card()).not.toBeNull();
    expect(button("Trigger").getAttribute("aria-haspopup")).toBe("dialog");
    expect(button("Trigger").getAttribute("aria-expanded")).toBe("true");
    await userEvent.tab({ shift: true });
    await wait(500);
    expect(card()).toBeNull();
    expect(button("Trigger").getAttribute("aria-expanded")).toBe("false");
  });

  it("openOnFocus: the focus of a mouse click does not open it", async () => {
    await render({ openOnFocus: true, delay: 5000 });
    await userEvent.click(button("Trigger"));
    await wait(500);
    expect(document.activeElement).toBe(button("Trigger"));
    expect(card()).toBeNull();
  });

  it("Escape with the focus in the card closes it, returns the focus and does not reopen it", async () => {
    await render({ openOnFocus: true });
    await tabToTrigger();
    await wait(300);
    expect(card()).not.toBeNull();
    button("Inside").focus();
    await wait(100);
    expect(card()).not.toBeNull();
    await userEvent.keyboard("{Escape}");
    await wait(600);
    expect(card()).toBeNull();
    expect(document.activeElement).toBe(button("Trigger"));
  });

  it("Escape with the focus on the trigger closes it", async () => {
    await render({ openOnFocus: true });
    await tabToTrigger();
    await wait(300);
    expect(card()).not.toBeNull();
    await userEvent.keyboard("{Escape}");
    await wait(600);
    expect(card()).toBeNull();
  });

  it("focus moving from the trigger into a button in the card keeps it open", async () => {
    await render({ openOnFocus: true });
    await tabToTrigger();
    await wait(300);
    button("Inside").focus();
    await wait(600);
    expect(card()).not.toBeNull();
    expect(document.activeElement).toBe(button("Inside"));
  });

  it("openOnClick opens on a click, without the delay", async () => {
    await render({ openOnClick: true, delay: 5000 });
    await userEvent.click(button("Trigger"));
    await wait(400);
    expect(card()).not.toBeNull();
  });

  it("a click in the card does not reach a React parent's onClick", async () => {
    let parent = 0;
    await render({ openOnClick: true }, () => parent++);
    await userEvent.click(button("Trigger"));
    await wait(400);
    expect(parent).toBe(1);
    await userEvent.click(button("Inside"));
    await wait(100);
    expect(parent).toBe(1);
  });

  it("disabled shows nothing", async () => {
    await render({ disabled: true, openOnClick: true, openOnFocus: true });
    await hoverTrigger();
    await wait(DELAY + 400);
    expect(card()).toBeNull();
    await userEvent.click(button("Trigger"));
    await wait(400);
    expect(card()).toBeNull();
  });

  it("aria-expanded on the trigger's button follows", async () => {
    await render({ openOnFocus: true });
    expect(button("Trigger").getAttribute("aria-expanded")).toBe("false");
    await tabToTrigger();
    await wait(300);
    expect(button("Trigger").getAttribute("aria-expanded")).toBe("true");
    await userEvent.keyboard("{Escape}");
    await wait(600);
    expect(button("Trigger").getAttribute("aria-expanded")).toBe("false");
  });

  it("a press outside closes it", async () => {
    await render({ openOnClick: true });
    await userEvent.click(button("Trigger"));
    await wait(400);
    expect(card()).not.toBeNull();
    await userEvent.click(button("Elsewhere"));
    await wait(600);
    expect(card()).toBeNull();
  });
});
