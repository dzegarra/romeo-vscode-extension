import { act, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import "../../tailwind.css";
import { LockedHint, type LockedHintProps } from "./LockedHint.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
const popup = () => document.querySelector<HTMLElement>('[role="dialog"]');
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === name)!;

async function draw(props: Partial<LockedHintProps> = {}) {
  const onEdit = vi.fn();
  const onClose = vi.fn();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <>
        <button>Elsewhere</button>
        <LockedHint point={{ x: 40, y: 60 }} open onEdit={onEdit} onClose={onClose} {...props} />
      </>,
    ),
  );
  await wait(200);
  return { onEdit, onClose };
}

/** The hint opens while a drag is still pressed, as the pages open it. */
function Dragged({ onClose }: { onClose: () => void }) {
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    // The first move with the button down is the drag's start; the release comes later.
    const move = (e: PointerEvent) => {
      if (e.buttons) setPoint((p) => p ?? { x: e.clientX, y: e.clientY });
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);
  return (
    <>
      <button>Card</button>
      <div style={{ marginTop: 200, height: 40 }}>Target</div>
      <LockedHint point={point} open={point !== null} onEdit={() => {}} onClose={onClose} />
    </>
  );
}

describe("LockedHint (059 FR-011)", () => {
  it("shows the text and the button, announces it and takes no focus", async () => {
    const { onEdit } = await draw();
    expect(popup()?.textContent).toContain("The plan is locked");
    expect(document.querySelector('[role="status"]')?.textContent).toBe("The plan is locked");
    expect(popup()!.contains(document.activeElement)).toBe(false);
    await userEvent.click(button("Edit plan"));
    expect(onEdit).toHaveBeenCalledOnce();
  });

  it("closed shows nothing and says nothing", async () => {
    await draw({ open: false });
    expect(popup()).toBeNull();
    expect(document.querySelector('[role="status"]')?.textContent).toBe("");
  });

  it("stays inside the window near its corner", async () => {
    await draw({ point: { x: window.innerWidth - 2, y: window.innerHeight - 2 } });
    const box = popup()!.getBoundingClientRect();
    expect(box.right).toBeLessThanOrEqual(window.innerWidth);
    expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
  });

  it("closes on Escape", async () => {
    const { onClose } = await draw();
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });

  it("closes on a press outside", async () => {
    const { onClose } = await draw();
    await userEvent.click(button("Elsewhere"));
    expect(onClose).toHaveBeenCalled();
  });

  it("the release of the drag that opened it does not close it", async () => {
    const onClose = vi.fn();
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => root!.render(<Dragged onClose={onClose} />));
    const target = [...host.querySelectorAll("div")].find((d) => d.textContent === "Target")!;
    await userEvent.dragAndDrop(button("Card"), target);
    await wait(300);
    expect(popup()).not.toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes when its time is up", async () => {
    const { onClose } = await draw({ duration: 500 });
    expect(onClose).not.toHaveBeenCalled();
    await wait(500);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("the time stops while hovered", async () => {
    const { onClose } = await draw({ duration: 600 });
    await userEvent.hover(button("Edit plan"));
    await wait(900);
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.unhover(button("Edit plan"));
    await wait(700);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("the time stops while it holds the focus", async () => {
    const { onClose } = await draw({ duration: 600 });
    await act(async () => button("Edit plan").focus());
    await wait(900);
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => button("Elsewhere").focus());
    await wait(700);
    expect(onClose).toHaveBeenCalledOnce();
  });
});
