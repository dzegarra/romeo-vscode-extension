import { describe, expect, it } from "vitest";
import {
  factOf,
  PR_SLUGS,
  R1,
  recordedPrs,
  recordedRefs,
  repositoryOf,
  type PrSlug,
} from "../../../test/support/pullRequestFixtures";
import { known, type Known } from "../sidebar/inputs";
import type { RepoRefs } from "./refs";
import { deletableBranches, type DeletableInput } from "./deletable";

const T = "2026-11-15T19:30:00Z";

function input(slug: PrSlug, extra: Partial<DeletableInput> = {}): DeletableInput {
  const repo = repositoryOf(slug);
  return {
    mine: known(
      recordedPrs(slug).map((p) => factOf(p)),
      T,
    ),
    refs: new Map<string, Known<RepoRefs>>([
      [
        repo.id.toLowerCase(),
        known(
          {
            names: new Set(recordedRefs(slug).map((r) => r.name.replace("refs/heads/", ""))),
            complete: true,
          },
          T,
        ),
      ],
    ]),
    repositories: known([repo], T),
    protectedRefs: known(new Map([[repo.id.toLowerCase(), new Set(["refs/heads/main"])]]), T),
    ...extra,
  };
}
const names = (out: ReturnType<typeof deletableBranches>) =>
  out.status === "known" ? out.value.map((b) => b.branch).sort() : out.status;

describe("deletableBranches (007 story 4 detection, T014)", () => {
  it.each(PR_SLUGS)("%s: the merged branch that was kept, and nothing else of the seed", (slug) => {
    expect(names(deletableBranches(input(slug)))).toEqual([`sidebar/${R1[slug]}-merged-kept`]);
  });

  it("an active PR from the branch keeps it", () => {
    const slug = "scrum";
    const i = input(slug);
    const kept = `sidebar/${R1[slug]}-merged-kept`;
    const active = {
      ...factOf(recordedPrs(slug)[0]!),
      id: 999,
      key: "x/999",
      status: "active" as const,
      sourceBranch: kept,
    };
    const mine = i.mine.status === "known" ? i.mine.value : [];
    expect(names(deletableBranches({ ...i, mine: known([...mine, active], T) }))).toEqual([]);
  });

  it("the default branch and a branch under a policy never go", () => {
    const slug = "basic";
    const i = input(slug);
    const repo = repositoryOf(slug);
    const kept = `sidebar/${R1[slug]}-merged-kept`;
    expect(
      names(
        deletableBranches({
          ...i,
          protectedRefs: known(
            new Map([[repo.id.toLowerCase(), new Set([`refs/heads/${kept}`])]]),
            T,
          ),
        }),
      ),
    ).toEqual([]);
    expect(
      names(
        deletableBranches({
          ...i,
          repositories: known([{ ...repo, defaultBranch: `refs/heads/${kept}` }], T),
        }),
      ),
    ).toEqual([]);
  });

  it("a repository with no policy at all: its branches can go", () => {
    expect(
      names(deletableBranches(input("agile-custom", { protectedRefs: known(new Map(), T) }))),
    ).toEqual(["sidebar/51-merged-kept"]);
  });

  it("someone else's completed PR is not mine to clean", () => {
    const i = input("cmmi");
    const mine = i.mine.status === "known" ? i.mine.value.map((p) => ({ ...p, mine: false })) : [];
    expect(names(deletableBranches({ ...i, mine: known(mine, T) }))).toEqual([]);
  });

  it("unknown inputs: unknown PRs → unknown; unknown refs, repositories or policies → no candidate", () => {
    expect(deletableBranches(input("agile", { mine: { status: "unknown" } })).status).toBe(
      "unknown",
    );
    expect(
      deletableBranches(input("agile", { mine: { status: "failed", reason: "network" } })).status,
    ).toBe("failed");
    expect(names(deletableBranches(input("agile", { refs: new Map() })))).toEqual([]);
    expect(
      names(deletableBranches(input("agile", { repositories: { status: "unknown" } }))),
    ).toEqual([]);
    expect(
      names(deletableBranches(input("agile", { protectedRefs: { status: "unknown" } }))),
    ).toEqual([]);
  });
});
