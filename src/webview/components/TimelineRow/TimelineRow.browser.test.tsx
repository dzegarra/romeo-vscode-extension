import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import "../../tokens.css";
import type { TimelineRow as Row } from "../../../core/timeline/types.ts";
import { TimelineRow } from "./TimelineRow.tsx";

// 022 US1: the first column of a Normal row is two lines; Compact stays one.

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});

async function draw(row: Row, density: "normal" | "compact" = "normal") {
  host = document.createElement("div");
  host.style.width = "300px";
  host.style.setProperty("--label-width", "300px");
  host.style.setProperty("--day-width", "56px");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<TimelineRow row={row} density={density} dayCount={5} />));
  return host.querySelector<HTMLElement>("[data-row-id]")!;
}

const pbi = { name: "Product Backlog Item", color: "#009CCC", icon: "icon_clipboard" };
const task = { name: "Task", color: "#F2CB1D", icon: "icon_clipboard" };
const committed = { name: "Committed", category: "InProgress", color: "#007acc" } as const;
const sprint = {
  name: "Sprint 3",
  start: "2026-11-16",
  finish: "2026-11-27",
  status: "current",
} as const;

const item = (withSprint: boolean): Row => ({
  id: "i123",
  kind: "item",
  label: {
    ref: { kind: "item", id: 123, type: pbi, state: committed },
    abbrev: "PBI",
    title: "Export the sprint report as CSV",
    ...(withSprint ? { sprint, sprintName: sprint.name } : {}),
  },
  spans: [],
  marks: [],
  expandable: false,
});
const prRow: Row = {
  id: "p45",
  kind: "pr",
  label: {
    ref: { kind: "pr", id: 45, prState: "active" },
    linkedRef: { kind: "item", id: 129, type: task, state: committed },
    abbrev: "Task",
    pr: { id: 45, abbrev: "PR" },
    sprint,
    state: "Active",
    title: "Write the CSV rows",
  },
  spans: [],
  marks: [],
  expandable: false,
};

const label = (row: HTMLElement) => row.firstElementChild as HTMLElement;
// The board's RowLabel: the head (badges and title, on the fold button's row), then the lines
// under it (normal) or after it (compact). A child row also holds the tree elbow and stem (aria-hidden).
const head = (row: HTMLElement) => label(row).firstElementChild as HTMLElement;
const lines = (row: HTMLElement) => [...label(row).children].slice(1) as HTMLElement[];
const line1 = (row: HTMLElement) => lines(row)[0]!;

it("a work item row: the head has the abbreviated badge and the title; the line the sprint and the state", async () => {
  const row = await draw(item(true));
  const h = head(row);
  expect(h.textContent).toContain("PBI123");
  expect(h.textContent).toContain("Export the sprint report as CSV");
  const l1 = line1(row);
  expect(l1.querySelector('[role="img"][aria-label^="Sprint 3"]')).not.toBeNull();
  expect(l1.textContent).toContain("Committed");
  expect(l1.textContent).toContain("·");
  expect(l1.textContent).not.toContain("Export the sprint report");
  // Two lines: the sprint and the state are below the title.
  expect(l1.getBoundingClientRect().top).toBeGreaterThanOrEqual(
    h.getBoundingClientRect().bottom - 1,
  );
});

it("a PR row adds the PR badge with its abbreviation after the task badge", async () => {
  const row = await draw(prRow);
  const text = head(row).textContent!;
  expect(text).toContain("Task129");
  expect(text).toContain("PR45");
  expect(text.indexOf("Task129")).toBeLessThan(text.indexOf("PR45"));
  expect(text).toContain("Write the CSV rows");
  expect(line1(row).textContent).toContain("Active");
});

it("a row without a sprint has no chip and no empty gap: the state alone", async () => {
  const row = await draw(item(false));
  const l1 = line1(row);
  expect(l1.querySelector('[aria-label^="Sprint"]')).toBeNull();
  expect(l1.textContent).not.toContain("·");
  expect(l1.textContent).toContain("Committed");
});

it("compact keeps the one-line label: title beside the badge, no abbreviation, no chip", async () => {
  const row = await draw(item(true), "compact");
  expect(lines(row)).toHaveLength(0);
  const h = head(row);
  expect(h.textContent).toContain("Export the sprint report as CSV");
  expect(h.textContent).not.toContain("PBI");
  expect(label(row).querySelector('[aria-label^="Sprint"]')).toBeNull();
  expect(row.getBoundingClientRect().height).toBe(28);
});

it("a child PR row has two lines at 48 px: task badge, PR badge and title, then sprint and state", async () => {
  const parent: Row = {
    ...item(true),
    expandable: true,
    expanded: true,
    children: [{ ...prRow, label: { ...prRow.label, sprint: undefined, sprintName: "Sprint 12" } }],
  };
  await draw(parent);
  const child = host!.querySelector<HTMLElement>("[data-pr]")!;
  const text = head(child).textContent!;
  expect(text.indexOf("Task129")).toBeGreaterThanOrEqual(0);
  expect(text.indexOf("Task129")).toBeLessThan(text.indexOf("PR45"));
  expect(text).toContain("Write the CSV rows");
  const l1 = line1(child).textContent!;
  expect(l1).toContain("S12");
  expect(l1).toContain("Active");
  expect(l1).not.toContain("Write the CSV rows");
  expect(child.getBoundingClientRect().height).toBe(48);
});

it("a compact child PR row stays one line with the title beside the badges", async () => {
  const parent: Row = { ...item(true), expandable: true, expanded: true, children: [prRow] };
  await draw(parent, "compact");
  const child = host!.querySelector<HTMLElement>("[data-pr]")!;
  expect(head(child).textContent).toContain("Write the CSV rows");
  expect(child.getBoundingClientRect().height).toBe(28);
});

// 022 US2: review rows say their time where Checkout was.
const waitingRow = (note: NonNullable<Row["note"]>): Row => ({
  id: "rrepo/60",
  kind: "review",
  label: {
    ref: { kind: "pr", id: 60, prState: "active" },
    title: "Retry webhooks",
    meta: "User 2",
  },
  spans: [{ from: 1, to: 3, kind: "phase", waiting: true, label: "Waiting for your vote" }],
  marks: [],
  note,
  expandable: false,
});

it("a waiting row draws its note and no Checkout", async () => {
  const el = await draw(waitingRow({ text: "overdue 3 h", tone: "overdue" }));
  expect(el.querySelector("[data-note=overdue]")?.textContent).toBe("overdue 3 h");
  expect(el.querySelector("button")).toBeNull();
  expect(el.textContent).not.toContain("Checkout");
});

it("a reviewed row is faded and draws the vote and the closing note", async () => {
  const row = waitingRow({ text: "✓ merged Mon 3", tone: "closed" });
  const el = await draw({
    ...row,
    faded: true,
    marks: [{ at: 2, kind: "vote", tone: "ok", count: 1, tooltip: ["You approved"] }],
  });
  expect(el.querySelector("[data-note=closed]")?.textContent).toBe("✓ merged Mon 3");
  expect(el.querySelector("[aria-label='You approved']")).not.toBeNull();
  expect(getComputedStyle(el.querySelector("[class*=bar]")!).opacity).toBe("0.7");
});

it("022 FR-021: waiting bars differ by urgency, and the forecast is dashed", async () => {
  const row = waitingRow({ text: "overdue 3 h", tone: "overdue" });
  const bar = (extra: object) => ({
    from: 1,
    to: 2,
    kind: "phase" as const,
    waiting: true,
    label: "Waiting for your vote",
    ...extra,
  });
  const el = await draw({
    ...row,
    spans: [
      bar({}),
      bar({ from: 2, to: 3, waitTone: "dueSoon" }),
      bar({ from: 3, to: 4, waitTone: "overdue" }),
      bar({ from: 4, to: 5, dashed: true }),
    ],
  });
  const bars = [...el.querySelectorAll<HTMLElement>("[class*=waitBar]")];
  expect(bars).toHaveLength(4);
  expect(bars[0]!.className).not.toMatch(/waitSoon|waitOver|waitForecast/);
  expect(bars[1]!.className).toContain("waitSoon");
  expect(bars[2]!.className).toContain("waitOver");
  expect(bars[3]!.className).toContain("waitForecast");
  expect(bars[3]!.textContent).toBe("");
});
