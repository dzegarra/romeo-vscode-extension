import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { TimelineRow as Row } from "../../../core/timeline/types.ts";
import { prKey, TimelineChildRows } from "./TimelineChildRows.tsx";

const pr = (extra: Partial<Row> = {}): Row => ({
  id: "p41",
  kind: "pr",
  label: { ref: { kind: "pr", id: 41, prState: "active" }, title: "Rows" },
  spans: [{ from: 1, to: 3, kind: "phase", label: "Review" }],
  marks: [
    { at: 1, kind: "push", count: 1, tooltip: ["Push"] },
    { at: 2, kind: "ci", tone: "bad", count: 1, tooltip: ["CI failed"] },
  ],
  dimmed: false,
  expandable: false,
  ...extra,
});
const task: Row = {
  id: "t9",
  kind: "task",
  label: {
    ref: {
      kind: "item",
      id: 9,
      type: { name: "Task", color: "#F2CB1D", icon: "icon_clipboard" },
      state: { name: "Active", category: "InProgress" },
    },
    title: "Do it",
  },
  spans: [],
  marks: [],
  action: { kind: "createPr", label: "Create pull request", key: "9" },
  dimmed: false,
  expandable: false,
};
const html = (rows: Row[], extra = {}) =>
  renderToStaticMarkup(
    <TimelineChildRows rows={rows} density="normal" dayCount={10} {...extra} />,
  );

describe("TimelineChildRows", () => {
  it("keys a pull request by its id as a string", () => {
    expect(prKey(pr())).toBe("41");
    expect(prKey(task)).toBeUndefined();
    expect(html([pr()])).toContain('data-pr="41"');
  });
  it("draws the failed CI at rest and the push only on hover", () => {
    const out = html([pr()]);
    expect(out).toContain("CI failed");
    expect(out.match(/onHover/g)).toHaveLength(1);
    expect(html([pr()], { eventsAlwaysVisible: true })).toContain("always");
  });
  it("says it reads, and that it failed", () => {
    expect(html([pr({ busy: true })])).toContain("reading history");
    expect(html([pr({ error: "x" })])).toContain("History could not be read");
  });
  it("fades a merged pull request unless asked not to", () => {
    const merged = pr({
      label: { ref: { kind: "pr", id: 41, prState: "merged" }, title: "Rows" },
    });
    expect(html([merged])).toContain("faded");
    expect(html([merged], { dimMerged: false })).not.toContain("faded");
  });
  it("offers Create pull request on a task", () => {
    expect(html([task])).toContain("Create pull request");
  });
});
