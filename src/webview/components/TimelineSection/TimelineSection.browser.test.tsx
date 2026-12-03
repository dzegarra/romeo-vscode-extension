import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import "../../tokens.css";
import { TimelineSection } from "./TimelineSection.tsx";

// 022 US2: "Reviewed by you" is folded at first and opens on its header.

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});

it("Reviewed by you hides its rows folded and shows them opened", async () => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const draw = (folded: boolean) =>
    act(async () =>
      root!.render(
        <TimelineSection
          section={{ id: "reviewed", title: "REVIEWED BY YOU", folded, summary: "2 reviewed" }}
        >
          <div data-row-id="v1">row</div>
        </TimelineSection>,
      ),
    );
  await draw(true);
  expect(host.querySelector("button")?.getAttribute("aria-expanded")).toBe("false");
  expect(host.querySelector("[data-row-id]")).toBeNull();
  expect(host.textContent).toContain("2 reviewed");
  await draw(false);
  expect(host.querySelector("button")?.getAttribute("aria-expanded")).toBe("true");
  expect(host.querySelector("[data-row-id]")).not.toBeNull();
});
