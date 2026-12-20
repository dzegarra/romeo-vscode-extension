import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import { Segments } from "./Segments.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});

const options = [
  { value: "a", label: "Alpha" },
  { value: "b", label: "Beta" },
];

it("selects on click, reports the value and marks the pressed segment", async () => {
  const onChange = vi.fn();
  function Host() {
    const [v, setV] = useState("a");
    return (
      <Segments
        label="Scope"
        value={v}
        options={options}
        onChange={(n) => {
          onChange(n);
          setV(n);
        }}
      />
    );
  }
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<Host />));
  const [a, b] = Array.from(host.querySelectorAll("button, [role=radio]"));
  expect(host.querySelector("[aria-label=Scope]")).not.toBeNull();
  expect(a!.hasAttribute("data-pressed")).toBe(true);
  await userEvent.click(b as HTMLElement);
  expect(onChange).toHaveBeenCalledWith("b");
  expect(b!.hasAttribute("data-pressed")).toBe(true);
  expect(a!.hasAttribute("data-pressed")).toBe(false);
  expect(b!.getAttribute("aria-pressed") ?? b!.getAttribute("aria-checked")).toBe("true");
});
