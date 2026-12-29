import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import "../../tailwind.css";
import { EditLockButton } from "./EditLockButton.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});

function Toggle() {
  const [locked, setLocked] = useState(true);
  return <EditLockButton locked={locked} onLock={setLocked} />;
}

describe("EditLockButton (059 FR-003)", () => {
  it("keeps its width and the focus across the mode change, and says it", async () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root!.render(<Toggle />));
    const button = host.querySelector("button")!;
    const status = host.querySelector('[role="status"]')!;
    // The accessible name: the face that is not hidden.
    const shown = () =>
      button.querySelector(':scope [aria-hidden="false"] > svg')!.parentElement!.textContent;
    const width = button.offsetWidth;
    expect(shown()).toBe("Edit plan");
    expect(status.textContent).toBe("");

    await userEvent.click(button);
    expect(shown()).toBe("Done");
    expect(button.offsetWidth).toBe(width);
    expect(document.activeElement).toBe(button);
    expect(status.textContent).toContain("Editing");

    await userEvent.keyboard("{Enter}");
    expect(shown()).toBe("Edit plan");
    expect(button.offsetWidth).toBe(width);
    expect(document.activeElement).toBe(button);
    expect(status.textContent).toBe("The plan is locked");
  });
});
