import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import "../../tailwind.css";
import { Button } from "./Button.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterEach(() => {
  document.documentElement.style.removeProperty("--vscode-textLink-foreground");
  document.documentElement.style.removeProperty("--vscode-descriptionForeground");
});

const refresh = (busy: boolean, onClick: () => void) => (
  <Button
    variant="icon"
    icon="refresh"
    label="Refresh"
    busy={busy}
    busyLabel="Refreshing…"
    onClick={onClick}
  />
);

async function render(el: React.ReactElement) {
  if (!host) {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  }
  await act(async () => root!.render(el));
}

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});

describe("Button busy (014 Refresh)", () => {
  it("ignores mouse, Enter and Space while busy, keeps focus, and presses again when idle", async () => {
    const onClick = vi.fn();
    await render(refresh(false, onClick));
    const button = host!.querySelector("button")!;
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    await render(refresh(true, onClick));
    expect(button.getAttribute("aria-label")).toBe("Refreshing…");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    button.focus();
    button.click(); // Playwright's own click waits for an enabled element
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard(" ");
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(button);
    await render(refresh(false, onClick));
    expect(button.getAttribute("aria-label")).toBe("Refresh");
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("turns the glyph while busy and lets it finish the turn when busy ends", async () => {
    // Outside VS Code the theme variables are undefined, so --link and --fg-muted would both fall back to black.
    document.documentElement.style.setProperty("--vscode-textLink-foreground", "rgb(0, 0, 255)");
    document.documentElement.style.setProperty(
      "--vscode-descriptionForeground",
      "rgb(128, 128, 128)",
    );
    await render(refresh(false, () => {}));
    const glyph = host!.querySelector("svg")!;
    const baseClasses = glyph.classList.length;
    await render(refresh(true, () => {}));
    expect(glyph.classList.length).toBeGreaterThan(baseClasses);
    const busyColour = getComputedStyle(glyph).color;
    await render(refresh(false, () => {}));
    // Still turning: the class goes only when the turn is done, and the last turn keeps the colour.
    expect(glyph.classList.length).toBeGreaterThan(baseClasses);
    expect(getComputedStyle(glyph).color).toBe(busyColour);
    await act(async () => {
      host!
        .querySelector("button")!
        .dispatchEvent(new AnimationEvent("animationiteration", { bubbles: true }));
    });
    expect(glyph.classList.length).toBe(baseClasses);
    // The kit eases the colour back, so it settles a moment later.
    await expect.poll(() => getComputedStyle(glyph).color).not.toBe(busyColour);
  });
});
