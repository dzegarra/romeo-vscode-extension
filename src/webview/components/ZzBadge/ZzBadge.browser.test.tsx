import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import "../../tokens.css";
import "../../tailwind.css";
import { ZzBadge } from "./ZzBadge.tsx";

it("shows the text and explains it in the title", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  await act(async () => root.render(<ZzBadge text="zZ 3d" title="No change for 3 working days" />));
  const el = host.querySelector("[title]");
  expect(el?.textContent).toBe("zZ 3d");
  expect(el?.getAttribute("title")).toBe("No change for 3 working days");
  await act(async () => root.unmount());
  host.remove();
});
