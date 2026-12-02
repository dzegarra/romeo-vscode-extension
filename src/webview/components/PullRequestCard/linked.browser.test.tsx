import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import { COMPLETED_PR, SCRUM_PRS } from "../../../../design/data.ts";
import { designPropsOf } from "../../myWork/prCardDesign.ts";
import { PullRequestCard, type LinkedEntry, type LinkedWorkItem } from "./PullRequestCard.tsx";

// Canvas v208: every linked work item of a PR card (two badges and "+N"), the "+N" list, and the
// hover card of an item the page does not hold.
const THEME: Record<string, string> = {
  "--vscode-editor-background": "#1f1f1f",
  "--vscode-sideBar-background": "#252526",
  "--vscode-foreground": "#cccccc",
  "--vscode-focusBorder": "#007fd4",
  "--vscode-descriptionForeground": "#9d9d9d",
};
for (const [name, value] of Object.entries(THEME))
  document.documentElement.style.setProperty(name, value);

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});

const item = (id: number): LinkedWorkItem => ({
  id,
  title: `Item ${id}`,
  type: { name: "Product Backlog Item", color: "#0078d4", icon: "" },
  state: { name: "Committed", category: "InProgress" },
});
const [pr] = SCRUM_PRS.reviews;

async function draw(
  linked: readonly LinkedEntry[],
  extra: Partial<Parameters<typeof PullRequestCard>[0]> = {},
) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <ul style={{ width: 300, listStyle: "none", padding: 0 }}>
        <PullRequestCard {...designPropsOf(pr!)} linked={linked} {...extra} />
      </ul>,
    ),
  );
  return host;
}
const head = (h: HTMLElement) => h.querySelector<HTMLElement>("[data-card-head]")!;
const badges = (h: HTMLElement) =>
  [...head(h).querySelectorAll("[data-hover-trigger]:not([data-hover-trigger=more])")].map(
    (b) => b.textContent,
  );
const pill = (h: HTMLElement) =>
  head(h).querySelector<HTMLElement>("[data-hover-trigger=more] button");

describe("a PR card with linked work items", () => {
  it("shows one, two and four items: the first two badges, then +N", async () => {
    let h = await draw([item(24)]);
    expect(badges(h)).toHaveLength(1);
    expect(pill(h)).toBeNull();
    await act(async () => root?.unmount());
    h.remove();
    h = await draw([item(24), item(31)]);
    expect(badges(h)).toHaveLength(2);
    expect(pill(h)).toBeNull();
    await act(async () => root?.unmount());
    h.remove();
    h = await draw([item(24), item(31), item(33), item(35)]);
    expect(badges(h)).toHaveLength(2);
    expect(badges(h)[0]).toContain("24");
    expect(badges(h)[1]).toContain("31");
    expect(pill(h)!.textContent).toBe("+2");
    const box = pill(h)!.getBoundingClientRect();
    expect(box.height).toBe(16);
  });

  it("the +N list opens on click, one row per remaining item; a row opens Details", async () => {
    const onOpenDetails = vi.fn();
    const h = await draw([item(24), item(31), item(33), item(35)], { onOpenDetails });
    await userEvent.click(pill(h)!);
    await vi.waitFor(() => expect(document.querySelector("[data-more-linked]")).not.toBeNull());
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.textContent).toContain("2 more linked work items");
    expect(dialog.textContent).toContain("Click a line to open it in the Details panel");
    const rows = [...dialog.querySelectorAll<HTMLButtonElement>("button[data-more-row]")];
    expect(rows.map((r) => r.dataset["moreRow"])).toEqual(["33", "35"]);
    expect(rows.every((r) => r.tagName === "BUTTON")).toBe(true);
    await userEvent.click(rows[1]!);
    expect(onOpenDetails).toHaveBeenCalledWith(35);
  });

  it("an item the page does not hold: a neutral badge, and grey lines in its hover card", async () => {
    const onRead = vi.fn();
    const h = await draw([item(24), { id: 31, missing: "reading" }], {
      linkedOpen: 31,
      onReadLinked: onRead,
    });
    expect(badges(h)).toHaveLength(2);
    await vi.waitFor(() =>
      expect(document.querySelector('[data-linked-status="reading"]')?.textContent).toBe(
        "Reading #31…",
      ),
    );
    expect(onRead).toHaveBeenCalledWith(31);
  });

  it("a failed read says so and offers one more try on the next hover", async () => {
    const onRead = vi.fn();
    await draw([item(24), { id: 31, missing: "failed" }], { linkedOpen: 31, onReadLinked: onRead });
    await vi.waitFor(() => {
      const t = document.querySelector('[data-linked-status="failed"]')?.textContent;
      expect(t).toContain("Couldn't read #31");
      expect(t).toContain("Hover again to try once more");
    });
  });

  it("a deleted or unreachable item says it is not available and is not read", async () => {
    const onRead = vi.fn();
    await draw([item(24), { id: 31, missing: "unavailable" }], {
      linkedOpen: 31,
      onReadLinked: onRead,
    });
    await vi.waitFor(() =>
      expect(document.querySelector('[data-linked-status="unavailable"]')?.textContent).toBe(
        "#31 is not available",
      ),
    );
    expect(onRead).not.toHaveBeenCalled();
  });
});

describe("the phases of a completed PR (020 US5)", () => {
  it("draws the timeline with the total, bands and marks; none without phases or compact", async () => {
    const { PHASES } = await import("../PhaseTimeline/phasesFixture.ts");
    const mine = { ...designPropsOf(COMPLETED_PR), linked: [] };
    let h = await draw([], { ...mine, phases: PHASES });
    const tl = h.querySelector<HTMLElement>("[data-phases]")!;
    expect(tl.getAttribute("aria-label")).toBe("Took 1 d 6 h");
    expect(tl.textContent).toContain("Took 1 d 6 h");
    expect(tl.querySelectorAll("[data-phase]").length).toBe(5);
    expect(tl.querySelectorAll("[data-mark]").length).toBe(5);
    expect(tl.querySelector("[data-mark=approve]")!.getAttribute("aria-label")).toContain(
      "User 2 approved",
    );
    await act(async () => root?.unmount());
    h.remove();
    h = await draw([], { ...mine });
    expect(h.querySelector("[data-phases]")).toBeNull();
    await act(async () => root?.unmount());
    h.remove();
    h = await draw([], { ...mine, phases: PHASES, density: "compact" });
    expect(h.querySelector("[data-phases]")).toBeNull();
  });
});
