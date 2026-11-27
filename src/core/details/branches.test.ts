import { describe, expect, it } from "vitest";
import { listOf } from "../../../test/support/myWorkFixtures";
import type { ProjectSlug } from "../../../test/fixtures";
import { allCards } from "../../store/sidebarFacts";
import { known } from "../sidebar/inputs";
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
      { name: "feature/a", repository: "playground", checkedOut: true },
      { name: "feature/b", checkedOut: false },
    ]);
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
