import { describe, expect, it } from "vitest";
import { listOf } from "../../../test/support/myWorkFixtures";
import type { ProjectSlug } from "../../../test/fixtures";
import { allCards } from "../../store/sidebarFacts";
import { known, UNKNOWN } from "../sidebar/inputs";
import { AS_OF, branchFacts, pullRequest } from "../sidebar/testing/facts";
import { buildBranches } from "./branches";
import { DEFAULT_DETAILS_SETTINGS, type DetailsInputs } from "./inputs";

const SLUGS: ProjectSlug[] = ["basic", "agile", "scrum", "cmmi"];
const base = {
  linked: [],
  sprints: [],
  fieldMeta: [],
  now: 0,
  settings: DEFAULT_DETAILS_SETTINGS,
};

describe.each(SLUGS)("buildBranches (%s)", (slug) => {
  const card = {
    ...allCards(listOf(slug))[0]!,
    branchRefs: [
      { repoId: "repo-1", branch: "feature/a" },
      { repoId: "repo-2", branch: "feature/b" },
    ],
  };

  it("a listed item: name, repository and checked out from the facts; no ahead or behind", () => {
    const rows = buildBranches({
      ...base,
      card,
      branchFacts: branchFacts({
        current: known({ repoId: "repo-1", branch: "feature/a" }, AS_OF),
      }),
      prFacts: {
        mine: known([pullRequest({ repoId: "repo-1", repoName: "playground" })], AS_OF),
        linked: known({}, AS_OF),
      },
    } as DetailsInputs);
    expect(rows.rows).toEqual([
      { name: "feature/a", repository: "playground", checkedOut: true, repoId: "repo-1" },
      { name: "feature/b", checkedOut: false, repoId: "repo-2" },
    ]);
  });

  describe("pull request badge and Create PR button (013, FR-007, SC-003)", () => {
    const one = [{ repoId: "repo-1", branch: "feature/a" }];
    const run = (
      over: Partial<DetailsInputs>,
      exists: Record<string, boolean> | null = {
        "repo-1/feature/a": true,
      },
    ) =>
      buildBranches({
        ...base,
        card: { ...card, branchRefs: one },
        branchFacts: branchFacts({ exists: exists ? known(exists, AS_OF) : UNKNOWN }),
        prFacts: { mine: known([], AS_OF), linked: known({}, AS_OF) },
        ...over,
      } as DetailsInputs).rows[0]!;
    const pr = (o: Parameters<typeof pullRequest>[0]) =>
      pullRequest({ repoId: "repo-1", sourceBranch: "feature/a", ...o });

    it("an active PR: badge with id, draft flag and 008's label; no button", () => {
      const row = run({
        prFacts: {
          mine: known(
            [pr({ id: 7, isDraft: true, statusId: "draft", statusLabel: "Draft" })],
            AS_OF,
          ),
          linked: known({}, AS_OF),
        },
      });
      expect(row.pullRequests).toEqual([{ id: 7, isDraft: true, status: "Draft" }]);
      expect(row.canCreatePullRequest).toBeUndefined();
    });

    it("two PRs (mine and linked, deduped by id): two entries", () => {
      const a = pr({ id: 1 });
      const b = pr({ id: 2, mine: false });
      const row = run({
        prFacts: { mine: known([a], AS_OF), linked: known({ [a.key]: a, [b.key]: b }, AS_OF) },
      });
      expect(row.pullRequests?.map((p) => p.id)).toEqual([1, 2]);
      expect(row.canCreatePullRequest).toBeUndefined();
    });

    it("matches the repository without case and ignores other branches or repositories", () => {
      const row = run({
        prFacts: {
          mine: known(
            [
              pr({ id: 1, repoId: "REPO-1" }),
              pr({ id: 2, sourceBranch: "feature/other" }),
              pr({ id: 3, repoId: "repo-2" }),
            ],
            AS_OF,
          ),
          linked: known({}, AS_OF),
        },
      });
      expect(row.pullRequests?.map((p) => p.id)).toEqual([1]);
    });

    it("no PR, branch exists, facts known: the button, no badge", () => {
      const row = run({});
      expect(row.canCreatePullRequest).toBe(true);
      expect(row.pullRequests).toBeUndefined();
    });

    it("completed or abandoned PRs only: the button, no badge", () => {
      const row = run({
        prFacts: {
          mine: known(
            [pr({ id: 1, status: "completed" }), pr({ id: 2, status: "abandoned" })],
            AS_OF,
          ),
          linked: known({}, AS_OF),
        },
      });
      expect(row.canCreatePullRequest).toBe(true);
      expect(row.pullRequests).toBeUndefined();
    });

    it("PR facts unknown or failed: neither", () => {
      for (const mine of [UNKNOWN, { status: "failed", reason: "network" } as const]) {
        const row = run({ prFacts: { mine, linked: known({}, AS_OF) } });
        expect(row.canCreatePullRequest).toBeUndefined();
        expect(row.pullRequests).toBeUndefined();
      }
      const row = run({ prFacts: { mine: known([], AS_OF), linked: UNKNOWN } });
      expect(row.canCreatePullRequest).toBeUndefined();
      expect(run({ prFacts: undefined }).canCreatePullRequest).toBeUndefined();
    });

    it("existence unknown or absent from the facts: no button", () => {
      expect(run({}, null).canCreatePullRequest).toBeUndefined();
      expect(run({}, {}).canCreatePullRequest).toBeUndefined();
    });

    it("a deleted branch: deleted, neither badge nor button", () => {
      const row = run(
        {
          prFacts: {
            mine: known([pr({ id: 9 })], AS_OF),
            linked: known({}, AS_OF),
          },
        },
        { "repo-1/feature/a": false },
      );
      expect(row.deleted).toBe(true);
      expect(row.pullRequests).toBeUndefined();
      expect(row.canCreatePullRequest).toBeUndefined();
      expect(run({}, { "repo-1/feature/a": false }).canCreatePullRequest).toBeUndefined();
    });

    it("never a badge and the button together", () => {
      for (const prs of [[], [pr({ id: 1 })], [pr({ id: 1, status: "completed" })]]) {
        const row = run({ prFacts: { mine: known(prs, AS_OF), linked: known({}, AS_OF) } });
        expect(!!row.pullRequests?.length && !!row.canCreatePullRequest).toBe(false);
      }
    });

    it("a not-listed item: neither", () => {
      const rows = buildBranches({
        ...base,
        item: {
          id: 1,
          rev: 1,
          fields: {},
          project: "P",
          type: "T",
          state: "S",
          relations: [{ rel: "ArtifactLink", url: "vstfs:///Git/Ref/proj%2Frepo%2FGBfeature%2Fx" }],
        },
      } as DetailsInputs).rows;
      expect(rows).toEqual([{ name: "feature/x" }]);
    });
  });

  it("unknown facts say nothing about being checked out", () => {
    const rows = buildBranches({ ...base, card } as DetailsInputs).rows;
    expect(rows.map((r) => r.checkedOut)).toEqual([undefined, undefined]);
    expect(rows.map((r) => r.name)).toEqual(["feature/a", "feature/b"]);
  });

  it("a not-listed item: names from its relations (ArtifactLink), nothing else", () => {
    const rows = buildBranches({
      ...base,
      item: {
        id: 1,
        rev: 1,
        fields: {},
        project: "P",
        type: "T",
        state: "S",
        relations: [
          {
            rel: "ArtifactLink",
            url: "vstfs:///Git/Ref/proj%2Frepo%2FGBfeature%2Fx",
          },
          { rel: "ArtifactLink", url: "vstfs:///Git/Commit/proj%2Frepo%2Fabc" },
          {
            rel: "System.LinkTypes.Related",
            url: "https://x/_apis/wit/workItems/5",
          },
        ],
      },
    } as DetailsInputs);
    expect(rows.rows).toEqual([{ name: "feature/x" }]);
  });

  it("no card and no relations: none", () => {
    expect(buildBranches(base as DetailsInputs)).toEqual({
      rows: [],
      canNewBranch: false,
    });
  });

  it("canNewBranch: true for a listed item with zero, one or several branches", () => {
    for (const branchRefs of [[], [{ repoId: "repo-1", branch: "feature/a" }], card.branchRefs]) {
      const model = buildBranches({ ...base, card: { ...card, branchRefs } } as DetailsInputs);
      expect(model.canNewBranch).toBe(true);
      expect(model.rows).toHaveLength(branchRefs.length);
    }
  });

  it("canNewBranch: false for a not-listed item, with or without relations", () => {
    expect(buildBranches(base as DetailsInputs).canNewBranch).toBe(false);
    const item = {
      id: 1,
      rev: 1,
      fields: {},
      project: "P",
      type: "T",
      state: "S",
      relations: [{ rel: "ArtifactLink", url: "vstfs:///Git/Ref/proj%2Frepo%2FGBfeature%2Fx" }],
    };
    expect(buildBranches({ ...base, item } as DetailsInputs).canNewBranch).toBe(false);
  });
});
