import { describe, expect, it } from "vitest";
import { parseArtifactLink } from "../links/devLinks";
import { branchLinkUrl } from "./linkUrl";

describe("branchLinkUrl (API-DEV-1)", () => {
  it("is the URL Azure DevOps writes: slashes as %2F, GB before the branch", () => {
    expect(branchLinkUrl("p-id", "r-id", "feature/16-pay")).toBe(
      "vstfs:///Git/Ref/p-id%2Fr-id%2FGBfeature%2F16-pay",
    );
  });
  it.each(["main", "feature/16-pay", "a/b/c", "weird name#1", "v1.2"])(
    "round trips through the parser: %s",
    (branch) => {
      expect(parseArtifactLink(branchLinkUrl("p1", "r1", branch), "Branch")).toMatchObject({
        kind: "branch",
        projectId: "p1",
        repositoryId: "r1",
        branch,
      });
    },
  );
});
