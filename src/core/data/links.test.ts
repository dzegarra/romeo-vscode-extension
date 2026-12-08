import { describe, expect, it } from "vitest";
import { applyReported, linkKey, linksFromRelations } from "./links";

describe("links (036/FR-010)", () => {
  it("builds link rows from work item relations only", () => {
    const rows = linksFromRelations("o", 5, [
      { rel: "System.LinkTypes.Hierarchy-Reverse", url: "https://x/_apis/wit/workItems/4" },
      { rel: "System.LinkTypes.Related", url: "https://x/_apis/wit/workItems/9" },
      { rel: "ArtifactLink", url: "vstfs:///Git/Commit/a%2Fb%2Fc" },
      { rel: "Hyperlink", url: "https://example.com" },
    ]);
    expect(rows).toEqual([
      {
        key: "o:5:System.LinkTypes.Hierarchy-Reverse:4",
        source: 5,
        target: 4,
        type: "System.LinkTypes.Hierarchy-Reverse",
      },
      {
        key: "o:5:System.LinkTypes.Related:9",
        source: 5,
        target: 9,
        type: "System.LinkTypes.Related",
      },
    ]);
    expect(linksFromRelations("o", 5, undefined)).toEqual([]);
  });

  it("adds active and removes inactive reported links", () => {
    const r = applyReported("o", [
      { source: 1, target: 2, rel: "System.LinkTypes.Hierarchy-Forward", isActive: true },
      { source: 3, target: 4, rel: "System.LinkTypes.Related", isActive: false },
    ]);
    expect(r.add.map((l) => l.key)).toEqual(["o:1:System.LinkTypes.Hierarchy-Forward:2"]);
    expect(r.remove).toEqual([linkKey("o", 3, "System.LinkTypes.Related", 4)]);
  });
});
