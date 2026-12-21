import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import "../../tailwind.css";
import { HoverCardHost } from "./HoverCardHost.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

const DELAY = 100;
const GRACE = 150;

function Demo({ enabled, rows }: { enabled: boolean; rows: number }) {
  const area = useRef<HTMLDivElement>(null);
  return (
    <div>
      <div ref={area} id="area" style={{ height: 150, overflow: "auto", padding: 20 }}>
        <button data-tip="item" data-id="1" style={{ margin: "0 0 400px" }}>
          Bar one
        </button>
        <button data-tip="item" data-id="2">
          Bar two
        </button>
        <div style={{ height: 600 }} />
      </div>
      <button id="outside">Outside</button>
      <HoverCardHost
        area={area}
        enabled={enabled}
        delay={DELAY}
        grace={GRACE}
        render={(t) => ({
          label: `Card ${t.id}`,
          content: (
            <div>
              <p>Card for {t.id}</p>
              <button>Inside</button>
              {Array.from({ length: rows }, (_, i) => (
                <p key={i}>Line {i}</p>
              ))}
            </div>
          ),
        })}
      />
    </div>
  );
}
async function render(enabled = true, rows = 0) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(<Demo enabled={enabled} rows={rows} />));
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const area = () => document.getElementById("area")!;
const bar = (n: number) => [...document.querySelectorAll<HTMLElement>("[data-tip]")][n - 1]!;
const card = () => document.querySelector<HTMLElement>("[role=dialog]");
const inside = () =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === "Inside")!;
async function shown() {
  await userEvent.hover(bar(1));
  await wait(DELAY + 400);
  expect(card()?.textContent).toContain("Card for 1");
}

describe("HoverCardHost", () => {
  it("opens after the delay on a data-tip element, and takes no focus", async () => {
    await render();
    await userEvent.hover(bar(1));
    await wait(DELAY / 3);
    expect(card()).toBeNull();
    await wait(DELAY + 400);
    expect(card()?.textContent).toContain("Card for 1");
    expect(card()!.closest("[aria-label]")?.getAttribute("aria-label")).toBe("Card 1");
    expect(card()!.contains(document.activeElement)).toBe(false);
  });

  it("keyboard focus opens it at once", async () => {
    await render();
    await userEvent.tab();
    expect(document.activeElement).toBe(bar(1));
    await wait(50);
    expect(card()?.textContent).toContain("Card for 1");
  });

  it("the focus of a press does not open it", async () => {
    await render();
    await userEvent.click(bar(1));
    await wait(DELAY + 400);
    expect(document.activeElement).toBe(bar(1));
    expect(card()).toBeNull();
  });

  it("leaving hides it after the grace, and entering the card keeps it", async () => {
    await render();
    await shown();
    await userEvent.unhover(bar(1));
    await wait(GRACE + 400);
    expect(card()).toBeNull();
    await shown();
    await userEvent.hover(inside());
    await wait(GRACE + 500);
    expect(card()).not.toBeNull();
    await userEvent.unhover(inside());
    await wait(GRACE + 500);
    expect(card()).toBeNull();
  });

  it("scrolling the area hides it", async () => {
    await render();
    await shown();
    area().scrollTop = 40;
    await wait(300);
    expect(card()).toBeNull();
  });

  it("a pointerdown in the area hides it", async () => {
    await render();
    await shown();
    area().dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    await wait(300);
    expect(card()).toBeNull();
  });

  it("data-dragging on the area hides it, and no card shows while it is set", async () => {
    await render();
    await shown();
    area().setAttribute("data-dragging", "");
    await wait(300);
    expect(card()).toBeNull();
    await userEvent.unhover(bar(1));
    await userEvent.hover(bar(1));
    await wait(DELAY + 400);
    expect(card()).toBeNull();
  });

  it("Escape hides it", async () => {
    await render();
    await shown();
    await userEvent.keyboard("{Escape}");
    await wait(300);
    expect(card()).toBeNull();
  });

  it("enabled=false shows nothing", async () => {
    await render(false);
    await userEvent.hover(bar(1));
    await wait(DELAY + 400);
    expect(card()).toBeNull();
    await userEvent.tab();
    await wait(200);
    expect(card()).toBeNull();
  });

  it("a card taller than the window stays inside it and scrolls", async () => {
    await render(true, 400);
    await shown();
    const box = card()!.getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
    const scroller = [card()!, ...card()!.querySelectorAll<HTMLElement>("div")].find(
      (d) => getComputedStyle(d).overflowY === "auto",
    )!;
    expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight);
    expect(scroller.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight);
  });
});
