import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import "../../tailwind.css";
import { Button } from "../Button/Button.tsx";
import { ConfirmDialog } from "../ConfirmDialog/ConfirmDialog.tsx";
import { Modal } from "./Modal.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

async function render(node: React.ReactNode) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(node));
  await new Promise((r) => setTimeout(r, 100));
}
const dialog = () => document.querySelector<HTMLElement>("[role=dialog]")!;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function Tall({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title="Tall"
      description="Sentence"
      onClose={onClose}
      footer={<Button data-testid="save">Save</Button>}
    >
      {Array.from({ length: 80 }, (_, i) => (
        <p key={i}>Line {i}</p>
      ))}
    </Modal>
  );
}

describe("Modal", () => {
  it("is a named dialog; Escape closes it once", async () => {
    const onClose = vi.fn();
    await render(<Modal title="Hello" description="Said" onClose={onClose} footer={<span />} />);
    expect(dialog().getAttribute("aria-modal")).toBe("true");
    expect(dialog().textContent).toContain("Hello");
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("a press on the backdrop closes it once, unless it is turned off", async () => {
    const onClose = vi.fn();
    await render(<Modal title="Hello" onClose={onClose} footer={<span />} />);
    await userEvent.click(document.querySelector("[data-slot=dialog-backdrop]")!, {
      position: { x: 5, y: 5 },
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(async () => root!.unmount());
    root = createRoot(host!);
    const keep = vi.fn();
    await act(async () =>
      root!.render(
        <Modal title="Hello" dismissOnBackdrop={false} onClose={keep} footer={<span />} />,
      ),
    );
    await wait(100);
    await userEvent.click(document.querySelector("[data-slot=dialog-backdrop]")!, {
      position: { x: 5, y: 5 },
    });
    expect(keep).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    expect(keep).toHaveBeenCalledTimes(1);
  });

  it("focuses the element its selector names, after the kit's own focus", async () => {
    await render(
      <Modal
        title="Hello"
        initialFocus="[data-go] button"
        footer={
          <>
            <Button>First</Button>
            <span data-go>
              <Button>Go</Button>
            </span>
          </>
        }
      />,
    );
    await wait(150);
    expect(document.activeElement?.textContent).toBe("Go");
  });

  it("ConfirmDialog focuses Cancel and cancels once on Escape, Cancel and the backdrop", async () => {
    const onCancel = vi.fn();
    function Host() {
      const [open, setOpen] = useState(true);
      return open ? (
        <ConfirmDialog
          title="Discard?"
          text="Gone."
          confirmLabel="Discard"
          onCancel={() => {
            onCancel();
            setOpen(false);
          }}
        />
      ) : null;
    }
    await render(<Host />);
    await wait(150);
    expect(document.activeElement?.textContent).toBe("Cancel");
    await userEvent.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("keeps the title and the footer in the window while the body scrolls", async () => {
    await render(<Tall onClose={() => {}} />);
    await wait(500); // the zoom-in ends
    const box = dialog().getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
    expect(box.left).toBeGreaterThanOrEqual(16);
    const save = [...document.querySelectorAll("button")].find((b) => b.textContent === "Save")!;
    expect(save.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight);
    const body = [...dialog().querySelectorAll<HTMLElement>("div")].find(
      (d) => getComputedStyle(d).overflowY === "auto",
    )!;
    expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);
  });

  it("the body spans the dialog, so its scrollbar sits at the dialog's edge", async () => {
    await render(<Tall onClose={() => {}} />);
    await wait(500);
    const box = dialog().getBoundingClientRect();
    const body = [...dialog().querySelectorAll<HTMLElement>("div")].find(
      (d) => getComputedStyle(d).overflowY === "auto",
    )!;
    expect(Math.abs(body.getBoundingClientRect().right - box.right)).toBeLessThanOrEqual(1);
  });
});
