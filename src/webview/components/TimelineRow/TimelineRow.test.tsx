import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { TimelineRow as Row } from "../../../core/timeline/types.ts";
import { TimelineRow } from "./TimelineRow.tsx";

const row: Row = {
  id: "i1",
  kind: "item",
  label: {
    ref: {
      kind: "item",
      id: 7,
      type: { name: "Story", color: "#0098C7", icon: "icon_book" },
      state: { name: "Active", category: "InProgress", color: "#007acc" },
    },
    title: "A title",
    next: { text: "Your move", tone: "yourMove" },
  },
  spans: [{ from: 1, to: 3, kind: "state", label: "Active" }],
  marks: [{ at: 3, kind: "finish", tone: "ok", count: 1, tooltip: ["Done"] }],
  expandable: false,
};
const html = (density: "normal" | "compact") =>
  renderToStaticMarkup(<TimelineRow row={row} density={density} dayCount={10} />);

describe("TimelineRow", () => {
  it("positions bars in days and shows the finish badge", () => {
    const out = html("normal");
    expect(out).toContain("left:calc(var(--day-width) * 1)");
    expect(out).toContain("width:calc(var(--day-width) * 2)");
    expect(out).toContain('aria-label="Done"');
  });
  it("draws a not started bar with its colour and a class per strength", () => {
    const out = (notStarted: "light" | "strong" | "custom") =>
      renderToStaticMarkup(
        <TimelineRow
          row={{
            ...row,
            spans: [{ from: 0, to: 2, kind: "state", label: "New", notStarted, colour: "#b2b2b2" }],
          }}
          density="normal"
          dayCount={10}
        />,
      );
    const light = out("light");
    expect(light).toContain("--c:#b2b2b2");
    expect(light).toMatch(/class="[^"]*nsLight/);
    expect(out("strong")).toMatch(/class="[^"]*nsStrong/);
    expect(out("custom")).toMatch(/class="[^"]*nsCustom/);
    expect(light).not.toMatch(/class="[^"]*nsStrong/);
  });
  it("draws the next step on line 2 in normal, not in compact", () => {
    expect(html("normal")).toContain("Your move");
    expect(html("compact")).not.toContain("Your move");
  });
  it("renders children only when given", () => {
    const out = renderToStaticMarkup(
      <TimelineRow
        row={{ ...row, children: [{ ...row, id: "c1" }] }}
        density="normal"
        dayCount={10}
      />,
    );
    expect(out.match(/data-row-id/g)).toHaveLength(2);
    expect(html("normal").match(/data-row-id/g)).toHaveLength(1);
  });
});

describe("disclosure (014 T028)", () => {
  const open = (expanded: boolean) =>
    renderToStaticMarkup(
      <TimelineRow
        row={{ ...row, expandable: true, expanded }}
        density="normal"
        dayCount={12}
        onToggle={() => undefined}
      />,
    );
  it("is a button with aria-expanded when the row can open", () => {
    expect(open(false)).toContain('role="button"');
    expect(open(false)).toContain('aria-expanded="false"');
    expect(open(true)).toContain('aria-expanded="true"');
  });
  it("is plain when the row cannot open", () => {
    expect(
      renderToStaticMarkup(<TimelineRow row={row} density="normal" dayCount={12} />),
    ).not.toContain("aria-expanded");
  });
  it("another person's row: the link text after the bar, and no Checkout whatever the model says", () => {
    const review: Row = {
      ...row,
      kind: "review",
      readOnly: true,
      action: { kind: "checkout", label: "Checkout", key: "r/1" },
      linkText: "Ana waits",
      linkTone: "need",
    };
    const out = renderToStaticMarkup(<TimelineRow row={review} density="normal" dayCount={10} />);
    expect(out).not.toContain("Checkout");
    expect(out).toContain("Ana waits");
    expect(out).toContain('data-read-only="true"');
    const yours = { ...review, readOnly: undefined, linkText: undefined };
    expect(
      renderToStaticMarkup(<TimelineRow row={yours} density="normal" dayCount={10} />),
    ).toContain("Checkout");
  });
});
