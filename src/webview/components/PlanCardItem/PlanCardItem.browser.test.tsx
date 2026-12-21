import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import "../../tailwind.css";
import { T } from "../../../../design/data.ts";
import { EstimateCard } from "../EstimateCard/EstimateCard.tsx";
import type { PlanItemModel } from "../PlanCard/planCardTypes.ts";
import { PlanCardItem, type PlanCardItemProps } from "./PlanCardItem.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

const model: PlanItemModel = {
  level: "requirement",
  id: 7,
  title: "Pay with a saved card",
  type: T.Pbi,
  category: "InProgress",
  hue: "var(--team-0)",
  tone: "committed",
  badges: [],
  effort: "3d",
};
async function render(props: Partial<PlanCardItemProps>) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <div style={{ padding: 60, width: 300 }}>
        <PlanCardItem model={model} {...props} />
      </div>,
    ),
  );
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const popup = () => document.querySelector<HTMLElement>("[data-slot=popover-content]");
const mark = () => document.querySelector<HTMLElement>("[aria-haspopup]")!;
const outside = (onAdd: () => void) => ({
  ...model,
  outside: { text: "Rosa is not a member", action: "Add Rosa", onAdd },
});

describe("PlanCardItem outside popup", () => {
  it("opens on hover and on keyboard focus; Escape closes it", async () => {
    await render({ model: outside(() => undefined), onSelect: vi.fn() });
    await userEvent.hover(mark());
    await wait(800);
    expect(popup()?.textContent).toContain("Rosa is not a member");
    await userEvent.unhover(mark());
    await wait(700);
    expect(popup()).toBeNull();
    mark().focus();
    await wait(400);
    expect(popup()).not.toBeNull();
    await userEvent.keyboard("{Escape}");
    await wait(600);
    expect(popup()).toBeNull();
  });

  it("its action fires without selecting the card or starting a drag", async () => {
    const onAdd = vi.fn();
    const onSelect = vi.fn();
    const onDragStart = vi.fn();
    await render({ model: outside(onAdd), onSelect, onDragStart });
    await userEvent.hover(mark());
    await wait(800);
    const add = [...popup()!.querySelectorAll("button")].find((b) => b.textContent === "Add Rosa")!;
    await userEvent.click(add);
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
    expect(onDragStart).not.toHaveBeenCalled();
  });
});

describe("PlanCardItem estimate editor", () => {
  it("a click inside does not select the card; Escape cancels once", async () => {
    const onSelect = vi.fn();
    const onCancel = vi.fn();
    await render({
      onSelect,
      onEstimate: () => undefined,
      estimateEditor: <EstimateCard value={3} label="Story Points" onCancel={onCancel} />,
    });
    await wait(500);
    const input = popup()!.querySelector("input")!;
    expect(document.activeElement).toBe(input);
    await userEvent.click(input);
    expect(onSelect).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
