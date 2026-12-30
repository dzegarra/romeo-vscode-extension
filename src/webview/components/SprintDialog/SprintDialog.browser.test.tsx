import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import "../../tailwind.css";
import { BLOCKS, FOR_MOVE, NO_NAME, ONE, OWN, RELEASE_PATH } from "./fixtures.ts";
import { SprintDialog, type SprintDialogProps } from "./SprintDialog.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function open(props: Partial<SprintDialogProps> = {}) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const onCreate = vi.fn();
  const onCancel = vi.fn();
  await act(async () =>
    root!.render(
      <SprintDialog
        data={ONE}
        releasePath={RELEASE_PATH}
        onCreate={onCreate}
        onCancel={onCancel}
        {...props}
      />,
    ),
  );
  await act(async () => wait(150));
  return { onCreate, onCancel };
}

const dialog = () => document.querySelector<HTMLElement>("[role=dialog]")!;
const button = (name: string) =>
  [...dialog().querySelectorAll("button")].find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent) === name,
  );
const names = () => [
  ...dialog().querySelectorAll<HTMLInputElement>("input[type=text], input:not([type])"),
];
const footer = () => dialog().querySelector("p[role=status], p[role=alert]")?.textContent;
const click = (name: string) => act(async () => button(name)!.click());

describe("SprintDialog", () => {
  it("has the suggestions, focuses Create and sends the shown drafts without closing", async () => {
    const { onCreate, onCancel } = await open();
    expect(dialog().textContent).toContain("Create Sprint 8");
    expect(dialog().textContent).toContain("For Team A and Team B, with the same dates.");
    expect(dialog().textContent).toContain("10 working days");
    expect(dialog().textContent).toContain("Monday");
    expect(footer()).toBe("Creates 1 iteration and adds it to 2 teams");
    expect(document.activeElement).toBe(button("Create"));
    await click("Create");
    expect(onCreate).toHaveBeenCalledWith([
      expect.objectContaining({
        start: ONE.drafts[0]!.start,
        end: ONE.drafts[0]!.end,
        iterations: [expect.objectContaining({ name: "Sprint 8" })],
      }),
    ]);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("adds sprints up to the last, and leaves out only the last added, never below the minimum", async () => {
    await open({ data: FOR_MOVE });
    expect(dialog().textContent).toContain("needs Sprint 8 and Sprint 9");
    expect(button("Next sprint")).toBeUndefined();
    expect(button("Leave out Sprint 9")).toBeUndefined();
    await click("Leave out Sprint 10");
    expect(button("Leave out Sprint 9")).toBeUndefined();
    await click("Next sprint");
    expect(button("Leave out Sprint 10")).toBeDefined();
  });

  it("waits for a name, then says the error once the field was left empty", async () => {
    await open({ data: NO_NAME });
    const [field] = names();
    expect(document.activeElement).toBe(field);
    expect(dialog().textContent).toContain("Type a name: “March A” has no number to raise.");
    expect(footer()).toBe("Type a name to create it");
    expect(button("Create")!.disabled).toBe(true);
    await userEvent.keyboard("S");
    // The same input: a message that goes does not remount it.
    expect(document.activeElement).toBe(field);
    expect(button("Create")!.disabled).toBe(false);
    await userEvent.keyboard("{Backspace}");
    await act(async () => field!.blur());
    expect(field!.getAttribute("aria-invalid")).toBe("true");
    expect(footer()).toBe("1 field to correct");
  });

  it("shows each block at its field and counts them", async () => {
    await open({ data: BLOCKS });
    const empty = dialog().querySelector<HTMLInputElement>("input[data-empty]")!;
    await act(async () => {
      empty.focus();
      empty.blur();
    });
    for (const text of [
      "The end is before the start.",
      "Sprint 8 exists with other dates, Jan 18 – 29. Use those dates or another name.",
      "Type a name.",
      "Type a date.",
      "A name cannot have a “?”.",
      "Two iterations have this name in Release 1.",
    ])
      expect(dialog().textContent).toContain(text);
    expect(footer()).toBe("6 fields to correct");
  });

  it("runs the checks again over the shown drafts, with each iteration's parent", async () => {
    const { onCreate } = await open({ data: OWN });
    expect(dialog().textContent).toContain("In Release 1\\Team A");
    expect(footer()).toBe("Creates 4 iterations and adds them to 2 teams");
    await click("Leave out New sprint 2");
    expect(footer()).toBe("Creates 2 iterations and adds them to 2 teams");
    await click("Create");
    expect(onCreate.mock.calls[0]![0]).toHaveLength(1);
  });

  it("leaves an emptied date out of the draft, and shows what the host refused", async () => {
    await open({ error: "Wait for the current move to finish." });
    expect(footer()).toBe("Wait for the current move to finish.");
    const month = dialog().querySelector<HTMLElement>("[role=spinbutton]")!;
    await act(async () => month.focus());
    await userEvent.keyboard("{Backspace}{Backspace}");
    expect(dialog().textContent).toContain("Type a date.");
    expect(button("Create")!.disabled).toBe(true);
  });

  it("Cancel and Escape ask to close", async () => {
    const { onCancel } = await open();
    await click("Cancel");
    await userEvent.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});
