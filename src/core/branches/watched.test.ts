import { describe, expect, it } from "vitest";
import { manifest } from "../../../test/fixtures";
import { baseBranchOf, watchedBranchesOf, type WatchedRepository } from "./watched";

// The four projects of the test organization, one repository each, as API-GIT-1 answers them.
const repos: WatchedRepository[] = manifest()
  .projects.filter((p) => ["agile", "basic", "cmmi", "scrum"].includes(p.slug))
  .map((p, i) => ({
    id: p.id,
    name: p.name,
    defaultBranch: i % 2 === 0 ? "refs/heads/main" : "refs/heads/develop",
  }));

describe("watched branches", () => {
  it("has four repositories to test on", () => expect(repos).toHaveLength(4));

  it("the base branch is the setting, else the default branch, never a literal name", () => {
    expect(baseBranchOf(repos[0]!, { baseBranch: "" })).toBe("main");
    expect(baseBranchOf(repos[1]!, { baseBranch: "" })).toBe("develop");
    expect(baseBranchOf(repos[1]!, { baseBranch: "release/2.0" })).toBe("release/2.0");
    expect(baseBranchOf({}, { baseBranch: "" })).toBeUndefined();
  });

  it("lists the base first, then the listed ones in order, per repository", () => {
    for (const r of repos) {
      const out = watchedBranchesOf(r, { baseBranch: "", watchedBranches: ["b", "a"] });
      expect(out.map((w) => [w.branch, w.isBase])).toEqual([
        [baseBranchOf(r, { baseBranch: "" }), true],
        ["b", false],
        ["a", false],
      ]);
      expect(out.every((w) => w.repository.id === r.id && w.repository.name === r.name)).toBe(true);
    }
  });

  it("ignores the base listed again and duplicates", () => {
    const out = watchedBranchesOf(repos[0]!, {
      baseBranch: "",
      watchedBranches: ["refs/heads/main", "x", "x", " ", "main"],
    });
    expect(out.map((w) => w.branch)).toEqual(["main", "x"]);
  });

  it("an empty repository with no base setting watches only the listed branches", () => {
    const out = watchedBranchesOf(
      { id: "1", name: "n" },
      { baseBranch: "", watchedBranches: ["x"] },
    );
    expect(out.map((w) => [w.branch, w.isBase])).toEqual([["x", false]]);
  });
});
