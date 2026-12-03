import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import { TimelineOptions, type ViewOptions } from "./TimelineOptions.tsx";

// The "Display your PRs to review" switch (022 T010): on by default, writes showReviews.

let root: Root | undefined;
let host: HTMLElement | undefined;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = host = undefined;
});

const base: ViewOptions = { groupCompleted: true, eventsAlwaysVisible: false, showWeekends: false };

function mount(value: ViewOptions, onChange = vi.fn()) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<TimelineOptions value={value} onChange={onChange} />));
  return onChange;
}
const sw = () =>
  host!.querySelector<HTMLElement>('[role="switch"][aria-label="Display your PRs to review"]')!;

describe("TimelineOptions, PRs to review", () => {
  it("reads as on when unset and turns off on click", async () => {
    const onChange = mount(base);
    expect(sw().getAttribute("aria-checked")).toBe("true");
    await userEvent.click(sw());
    expect(onChange).toHaveBeenCalledWith("showReviews", false);
  });

  it("off turns on on click", async () => {
    const onChange = mount({ ...base, showReviews: false });
    expect(sw().getAttribute("aria-checked")).toBe("false");
    await userEvent.click(sw());
    expect(onChange).toHaveBeenCalledWith("showReviews", true);
  });
});
