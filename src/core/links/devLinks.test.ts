import { describe, expect, it } from "vitest";
import { projectAnswer } from "../../../test/fixtures";
import { parseArtifactLink } from "./devLinks";
import type { Relation } from "./model";
import { parseRelations } from "./parseRelations";

const P = "496508da-24ab-4c2a-8777-ad25669b6129";
const R = "affcfc60-188a-4dd8-8b10-03927fd354e5";

describe("development links (005/FR-007, API-DEV-1)", () => {
  it("branch with %2F and slashes in the name", () => {
    expect(
      parseArtifactLink(`vstfs:///Git/Ref/${P}%2F${R}%2FGBfeature%2F16-store-cards`, "Branch"),
    ).toEqual({
      kind: "branch",
      projectId: P,
      repositoryId: R,
      branch: "feature/16-store-cards",
    });
  });
  it("commit and pull request with %2f (written by Azure DevOps)", () => {
    expect(parseArtifactLink(`vstfs:///Git/Commit/${P}%2f${R}%2f0130893ef79e`)).toMatchObject({
      kind: "commit",
      commitId: "0130893ef79e",
    });
    expect(parseArtifactLink(`vstfs:///Git/PullRequestId/${P}%2f${R}%2f2`)).toMatchObject({
      kind: "pullRequest",
      pullRequestId: 2,
    });
  });
  it("unknown artifact kinds are kept raw with their name", () => {
    expect(parseArtifactLink("vstfs:///Wiki/WikiPage/x", "Wiki page")).toEqual({
      kind: "other",
      url: "vstfs:///Wiki/WikiPage/x",
      name: "Wiki page",
    });
    expect(parseArtifactLink("vstfs:///Git/Ref/broken")).toMatchObject({ kind: "other" });
  });
  it("the recorded links of the playground repository (#12, #16, #17)", () => {
    const items = projectAnswer<{ value: { id: number; relations?: Relation[] }[] }>(
      "agile",
      "workitems.json",
    ).value;
    const dev = (id: number) =>
      parseRelations(items.find((w) => w.id === id)!.relations).development.map((d) => d.kind);
    expect(dev(12)).toEqual(expect.arrayContaining(["commit", "pullRequest"]));
    expect(dev(16).filter((k) => k === "pullRequest")).toHaveLength(2);
    expect(dev(17)).toEqual(["branch"]);
  });
});
