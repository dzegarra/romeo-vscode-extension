import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../../tokens.css";
import { IterationPicker } from "../IterationPicker/IterationPicker.tsx";
import { PeoplePicker } from "../PeoplePicker/PeoplePicker.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

function Both() {
  const [open, setOpen] = useState(true);
  return (
    <div style={{ display: "flex", gap: 8 }}>
      <IterationPicker
        iterations={[
          { id: "a", name: "Sprint 1", team: "Web", current: false, chosen: true },
          { id: "b", name: "Sprint 2", team: "Web", current: false, chosen: false },
        ]}
        open={open}
        onOpenChange={setOpen}
      />
      <PeoplePicker picker={{ count: 0, teams: [], people: [] }} open={false} />
    </div>
  );
}

describe("PickerPopover", () => {
  it("gives both triggers the same height and closes on an outside click", async () => {
    host = document.body.appendChild(document.createElement("div"));
    host.style.cssText = "position:relative;width:700px;height:500px";
    root = createRoot(host);
    await act(async () => root!.render(<Both />));
    const triggers = [...host.querySelectorAll<HTMLElement>("button[aria-haspopup=dialog]")];
    expect(triggers).toHaveLength(2);
    const [a, b] = triggers.map((t) => t.getBoundingClientRect().height);
    expect(a).toBe(b);
    expect(host.querySelector("[role=dialog]")).not.toBeNull();
    await act(async () => {
      document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await new Promise((r) => setTimeout(r, 300));
    expect(host.querySelector("[role=dialog]")).toBeNull();
  });
});
