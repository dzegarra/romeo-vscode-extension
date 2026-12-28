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
  expandable: false,
};
const html = (rows: Row[], extra = {}) =>
  renderToStaticMarkup(<TimelineChildRows rows={rows} density="normal" dayCount={10} {...extra} />);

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
  it("draws several comments as one bigger dot, the number only in its tooltip", () => {
    const comments = (n: number) =>
      html([
        pr({
          marks: Array.from({ length: n }, (_, i) => ({
            at: 2,
            kind: "comment" as const,
            count: 1,
            tooltip: [`User ${String(i + 1)} commented`],
          })),
        }),
      ]);
    expect(comments(3)).toContain('aria-label="3 comments. User 1 commented. User 2');
    expect(comments(3)).toMatch(/class="[^"]*comments[^"]*"[^>]*><\/span>/);
    expect(comments(1)).toContain('aria-label="User 1 commented"');
    expect(comments(1)).not.toMatch(/class="[^"]*comments/);
  });
  it("says it reads, and that it failed", () => {
    expect(html([pr({ busy: true })])).toContain("reading history");
    expect(html([pr({ error: "x" })])).toContain("History could not be read");
  });
  it("never fades a merged pull request", () => {
    const merged = pr({
      label: { ref: { kind: "pr", id: 41, prState: "merged" }, title: "Rows" },
    });
    expect(html([merged])).not.toContain("faded");
  });
  it("offers Create pull request on a task", () => {
    expect(html([task])).toContain("Create pull request");
  });
  it("another person's rows: no button, the link text after the bar, CI failed alone", () => {
    const out = html([
      pr({
        readOnly: true,
        side: { text: "CI failed", tone: "bad" },
        linkText: "Ana waits",
        linkTone: "need",
      }),
      { ...task, readOnly: true },
    ]);
    expect(out).not.toContain("Create pull request");
    expect(out).toContain("Ana waits");
    expect(out).toContain("CI failed");
    expect(out).toContain('data-read-only="true"');
    // Yours keeps its button.
    expect(html([task])).toContain("Create pull request");
  });
  it("draws the link text on its own, in the tone of the link", () => {
    const out = html([pr({ readOnly: true, linkText: "your #3 waits on it", linkTone: "link" })]);
    expect(out).toContain("your #3 waits on it");
    expect(out).toContain("linkInfo");
    expect(html([pr({ linkText: "your review 5 h", linkTone: "need" })])).toContain("linkNeed");
  });
});
