import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import "../../tailwind.css";
import { CANDIDATES, FEATURE, NOTHING, TARGET, typeOf } from "./releaseFixtures.stories.ts";
import { ReleaseMoveDialog, type ReleaseMoveDialogProps } from "./ReleaseMoveDialog.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

const wait = (ms = 200) => act(async () => new Promise<void>((r) => setTimeout(r, ms)));

async function open(props: Partial<ReleaseMoveDialogProps> = {}) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const calls = { onTarget: vi.fn(), onConfirm: vi.fn(), onRetry: vi.fn(), onCancel: vi.fn() };
  const render = (more: Partial<ReleaseMoveDialogProps> = {}) =>
    act(async () =>
      root!.render(
        <ReleaseMoveDialog data={FEATURE} typeOf={typeOf} {...calls} {...props} {...more} />,
      ),
    );
  await render();
  await wait();
  return { ...calls, render };
}

const dialog = () => document.querySelector<HTMLElement>("[role=dialog]")!;
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === name);
const rows = () => [...document.querySelectorAll<HTMLElement>("[cmdk-item]")];

describe("ReleaseMoveDialog", () => {
  it("picks a target with the keyboard, then confirms the plan shown", async () => {
    const { onTarget, onConfirm, render } = await open();
    expect(button("Move")!.disabled).toBe(true);
    dialog().querySelector<HTMLElement>("[role=combobox]")!.focus();
    await act(async () => userEvent.keyboard("{Enter}"));
    await wait();
    // Opens at the first iteration that is not past.
    expect(rows().find((r) => r.dataset["selected"] === "true")?.textContent).toContain(
      "Release 2",
    );
    await act(async () => userEvent.keyboard("{Enter}"));
    await wait();
    expect(onTarget).toHaveBeenCalledWith(TARGET);
    expect(dialog().textContent).toContain("Reading Release 2…");
    await render({ parts: { target: TARGET, candidates: CANDIDATES } });
    expect(dialog().textContent).toContain("Writes 13 items · one group in Changes");
    expect(dialog().textContent).toContain("#1061 loses its dates (2 Mar – 10 Apr)");
    expect(dialog().textContent).toContain("#1042 ends on 27 Mar instead of 10 Apr");
    await act(async () => userEvent.click(button("Move")!));
    expect(onConfirm).toHaveBeenCalledWith({ target: TARGET, parts: {} }, expect.any(String));
  });

  it("closes the popup alone on Escape, then the dialog", async () => {
    const { onCancel } = await open();
    dialog().querySelector<HTMLElement>("[role=combobox]")!.focus();
    await act(async () => userEvent.keyboard("{Enter}"));
    await wait();
    await act(async () => userEvent.keyboard("{Escape}"));
    await wait();
    expect(rows()).toHaveLength(0);
    expect(onCancel).not.toHaveBeenCalled();
    await act(async () => userEvent.keyboard("{Escape}"));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("asks for no target when there is nothing to move", async () => {
    await open({ data: NOTHING });
    expect(dialog().textContent).toContain("There is nothing to move");
    expect(dialog().querySelector("[role=combobox]")).toBeNull();
    expect(button("Move")).toBeUndefined();
    expect(button("Close")).toBeDefined();
  });

  it("gives the focus back when it goes", async () => {
    const opener = document.body.appendChild(document.createElement("button"));
    opener.focus();
    await open();
    await act(async () => root!.render(<></>));
    await wait();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});
