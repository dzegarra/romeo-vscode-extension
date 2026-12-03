import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BranchLane } from "./BranchLane.tsx";

const lane = {
  id: "r1|main",
  label: "Pipelines on main",
  spans: [
    { start: 1, end: 3, red: false, tip: "green" },
    { start: 3, end: 5, red: true, tip: "red" },
  ],
  merges: [{ at: 2.5, pr: 14001, tip: "PR 14001 merged" }],
  culprits: [{ at: 3, text: "PR 14001 → red" }],
  tag: { text: "broken 3 h", at: 5 },
};

describe("BranchLane", () => {
  it("positions spans, ticks and the PR that broke it in days", () => {
    const out = renderToStaticMarkup(<BranchLane lane={lane} dayCount={8} />);
    expect(out).toContain("Pipelines on main");
    expect(out).toContain("left:calc(var(--day-width) * 1)");
    expect(out).toContain("width:calc(var(--day-width) * 2)");
    expect(out).toContain('aria-label="PR 14001 merged"');
    expect(out).toContain("PR 14001 → red");
    expect(out).toContain("broken 3 h");
  });

  it("says when there is no run", () => {
    const out = renderToStaticMarkup(
      <BranchLane
        lane={{ ...lane, spans: [], merges: [], culprits: [], note: "No run" }}
        dayCount={8}
      />,
    );
    expect(out).toContain("No run");
  });
});
