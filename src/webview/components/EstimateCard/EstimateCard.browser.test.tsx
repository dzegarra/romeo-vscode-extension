import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import { EstimateCard, type EstimateCardProps } from "./EstimateCard.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  host = undefined;
});

function render(props: EstimateCardProps = {}) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<EstimateCard {...props} />));
  return host.querySelector("input")!;
}

describe("EstimateCard", () => {
  it("starts with the value, focused", () => {
    const input = render({ value: 3 });
    expect(input.value).toBe("3");
    expect(document.activeElement).toBe(input);
  });

  it("Enter writes the number; a comma counts as a point", async () => {
    const onWrite = vi.fn();
    const input = render({ value: 3, onWrite });
    await userEvent.fill(input, "5,5");
    await userEvent.keyboard("{Enter}");
    expect(onWrite).toHaveBeenCalledWith(5.5);
  });

  it("an empty input removes the estimate", async () => {
    const onWrite = vi.fn();
    const input = render({ value: 3, onWrite });
    await userEvent.clear(input);
    expect(host!.textContent).toContain("removes");
    await userEvent.keyboard("{Enter}");
    expect(onWrite).toHaveBeenCalledWith(undefined);
  });

  it("an invalid number is flagged and does not write", async () => {
    const onWrite = vi.fn();
    const input = render({ draft: "abc", onWrite });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(host!.querySelector("[role=alert]")).not.toBeNull();
    await userEvent.keyboard("{Enter}");
    expect(onWrite).not.toHaveBeenCalled();
  });

  it("Esc cancels without writing", async () => {
    const onWrite = vi.fn();
    const onCancel = vi.fn();
    render({ value: 3, onWrite, onCancel });
    await userEvent.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalled();
    expect(onWrite).not.toHaveBeenCalled();
  });

  it("while writing the input is locked", () => {
    const input = render({ value: 3, writing: true });
    expect(input.disabled).toBe(true);
    expect(host!.textContent).toContain("Writing");
  });
});
