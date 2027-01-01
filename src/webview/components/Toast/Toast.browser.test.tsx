import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import "../../tailwind.css";
import { Toast, type ToastMessage } from "./Toast.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});

const TIMEOUT = 300;
/** For the hover: Playwright waits for the toast to stop moving first, which takes over 300 ms. */
const HOVER_TIMEOUT = 1000;
const undo = vi.fn();
const dismiss = vi.fn();
let show: (toast: ToastMessage | null) => void;

function Harness({ timeout }: { timeout: number }) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  show = setToast;
  return (
    <Toast
      toast={toast}
      timeout={timeout}
      onUndo={undo}
      onDismiss={() => {
        dismiss();
        setToast(null);
      }}
    />
  );
}

async function mount(timeout = TIMEOUT) {
  undo.mockClear();
  dismiss.mockClear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<Harness timeout={timeout} />));
}

const messages = () => [...host!.querySelectorAll("p")].map((p) => p.textContent);
const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)));
const say = (id: number, message: string) => act(async () => show({ id, message }));

describe("Toast (059 FR-013)", () => {
  it("shows one message in a polite live region, replaced by the next", async () => {
    await mount();
    await say(1, "Moved #1 to Sprint 7");
    expect(host!.querySelector('[aria-live="polite"]')!.textContent).toContain("Moved #1");
    await say(2, "Moved #2 to Sprint 8");
    expect(messages()).toEqual(["Moved #2 to Sprint 8"]);
  });

  it("goes after its time and says so", async () => {
    await mount();
    await say(1, "Moved #1 to Sprint 7");
    await vi.waitFor(() => expect(messages()).toEqual([]));
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it("stays while the pointer is on it", async () => {
    await mount(HOVER_TIMEOUT);
    await say(1, "Moved #1 to Sprint 7");
    await userEvent.hover(host!.querySelector("p")!);
    await wait(HOVER_TIMEOUT * 2);
    expect(messages()).toHaveLength(1);
    await userEvent.unhover(host!.querySelector("p")!);
    await vi.waitFor(() => expect(messages()).toEqual([]), { timeout: HOVER_TIMEOUT * 2 });
  });

  it("stays while the focus is on it; Undo calls back and takes it away", async () => {
    await mount();
    await say(1, "Moved #1 to Sprint 7");
    await userEvent.tab();
    await userEvent.tab();
    expect(document.activeElement?.textContent).toBe("Undo");
    await wait(TIMEOUT * 2);
    expect(messages()).toHaveLength(1);
    await userEvent.keyboard("{Enter}");
    expect(undo).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(messages()).toEqual([]));
  });

  it("is taken away by the caller without a dismiss, and can be shown again", async () => {
    await mount();
    await say(1, "Moved #1 to Sprint 7");
    await act(async () => show(null));
    await vi.waitFor(() => expect(messages()).toEqual([]));
    expect(dismiss).not.toHaveBeenCalled();
    await say(2, "Moved #2 to Sprint 8");
    expect(messages()).toEqual(["Moved #2 to Sprint 8"]);
  });
});
