import { describe, expect, it } from "vitest";
import { PR_SLUGS, recordedRefs, repoIdOf } from "../../../test/support/pullRequestFixtures";
import { known, type Known } from "../sidebar/inputs";
import { branchKey } from "./key";
import { existence, type RepoRefs } from "./refs";

const T = "2026-11-15T19:30:00Z";
const refsOf = (slug: (typeof PR_SLUGS)[number]): Known<RepoRefs> =>
  known(
    {
      names: new Set(recordedRefs(slug).map((r) => r.name.replace("refs/heads/", ""))),
      complete: true,
    },
    T,
  );

describe("existence of linked branches (007 story 1, T006)", () => {
  it("Agile: feature/16-store-cards of playground exists; an invented branch does not", () => {
    const repo = repoIdOf("agile");
    const out = existence(
      [
        { repoId: repo, branch: "feature/16-store-cards" },
        { repoId: repo, branch: "feature/never-made" },
      ],
      new Map([[repo.toLowerCase(), refsOf("agile")]]),
    );
    expect(out).toEqual({
      [branchKey(repo, "feature/16-store-cards")]: true,
      [branchKey(repo, "feature/never-made")]: false,
    });
  });

  it.each(PR_SLUGS)("%s: names are compared exactly, never by prefix (API-GIT-2)", (slug) => {
    const repo = repoIdOf(slug);
    const r1 = { basic: 2, agile: 12, scrum: 24, cmmi: 36, "agile-custom": 51 }[slug];
    const out = existence(
      [
        { repoId: repo, branch: `sidebar/${r1}-ci-pass` },
        { repoId: repo, branch: `sidebar/${r1}-ci` },
        { repoId: repo, branch: `sidebar/${r1}-merged-kept` },
        { repoId: repo, branch: "sidebar/finish-first" },
      ],
      new Map([[repo.toLowerCase(), refsOf(slug)]]),
    );
    expect(out[branchKey(repo, `sidebar/${r1}-ci-pass`)]).toBe(true);
    expect(out[branchKey(repo, `sidebar/${r1}-ci`)]).toBe(false);
    expect(out[branchKey(repo, `sidebar/${r1}-merged-kept`)]).toBe(true);
    // Completed with "delete source branch": gone.
    expect(out[branchKey(repo, "sidebar/finish-first")]).toBe(false);
  });

  it("a repository whose refs are unknown or failed leaves its branches out", () => {
    const out = existence(
      [
        { repoId: "r1", branch: "a" },
        { repoId: "r2", branch: "b" },
        { repoId: "r3", branch: "c" },
      ],
      new Map<string, Known<RepoRefs>>([
        ["r1", { status: "unknown" }],
        ["r2", { status: "failed", reason: "forbidden" }],
        ["r3", known({ names: new Set(["c"]), complete: true }, T)],
      ]),
    );
    expect(out).toEqual({ [branchKey("r3", "c")]: true });
  });

  it("an incomplete list (a full page) says nothing about a branch it does not list", () => {
    const out = existence(
      [
        { repoId: "r", branch: "listed" },
        { repoId: "r", branch: "not-listed" },
      ],
      new Map([["r", known({ names: new Set(["listed"]), complete: false }, T)]]),
    );
    expect(out).toEqual({ [branchKey("r", "listed")]: true });
  });

  it("the same branch linked from several cards is one entry; the repository id matches in any case", () => {
    const out = existence(
      [
        { repoId: "ABC", branch: "x" },
        { repoId: "abc", branch: "x" },
      ],
      new Map([["abc", known({ names: new Set(["x"]), complete: true }, T)]]),
    );
    expect(Object.keys(out)).toEqual([branchKey("abc", "x")]);
  });
});
