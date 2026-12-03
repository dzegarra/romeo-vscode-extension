import type { ActionsModel } from "../../webview/detailsProtocol";
import { describe, expect, it } from "vitest";
import type { ProjectSlug } from "../../../test/fixtures";
import { listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import { allCards } from "../../store/sidebarFacts";
import type { WorkItemCard } from "../myWork/model";
import { known, NO_BRANCH_FACTS, type PullRequestFact } from "../sidebar/inputs";
import { AS_OF, branchFacts, pullRequest } from "../sidebar/testing/facts";
import { buildTrack } from "../track/track";
import { buildActions, headerOverflow } from "./actions";
import { DEFAULT_DETAILS_SETTINGS, type DetailsInputs } from "./inputs";

const SLUGS: ProjectSlug[] = ["basic", "agile", "scrum", "cmmi"];
const BRANCH = { repoId: "repo-1", branch: "feature/1" };

const cardOf = (slug: ProjectSlug): WorkItemCard => ({
  ...allCards(listOf(slug))[0]!,
  branchRefs: [],
  pullRequestRefs: [],
});

function run(
  slug: ProjectSlug,
  opts: {
    branch?: boolean;
    checkedOut?: boolean;
    prs?: PullRequestFact[];
    listed?: boolean;
    worktree?: boolean;
  } = {},
) {
  const prs = opts.prs ?? [];
  const card: WorkItemCard = {
    ...cardOf(slug),
    branchRefs: opts.branch || opts.checkedOut ? [BRANCH] : [],
    pullRequestRefs: prs.map((p) => ({ repoId: p.repoId, id: p.id })),
  };
  const inputs = {
    linked: [],
    sprints: [],
    fieldMeta: [],
    now: 0,
    settings: DEFAULT_DETAILS_SETTINGS,
    process: processModelOf(slug),
    ...(opts.listed === false ? {} : { card }),
    branchFacts: branchFacts({
      current: known(opts.checkedOut ? BRANCH : null, AS_OF),
      worktrees: known(opts.worktree ? [{ ...BRANCH, path: "/w/feature-1" }] : [], AS_OF),
    }),
    prFacts: {
      mine: known(prs, AS_OF),
      linked: known(Object.fromEntries(prs.map((p) => [p.key, p])), AS_OF),
    },
  } as DetailsInputs;
  const track =
    opts.listed === false
      ? undefined
      : buildTrack({
          card,
          process: inputs.process!,
          pullRequests: inputs.prFacts!,
          branches: inputs.branchFacts!,
        });
  return buildActions(inputs, track);
}

describe.each(SLUGS)("buildActions (%s)", (slug) => {
  it("no linked branch: Create branch", () => {
    const a = run(slug);
    expect(a.primary).toEqual({ action: "createBranch" });
    expect(a.checkout).toBeUndefined();
  });

  it("a branch not checked out and no PR: Checkout is the next step", () => {
    const a = run(slug, { branch: true });
    expect(a.primary).toBeUndefined();
    expect(a.checkout).toEqual({
      branch: "feature/1",
      menu: ["deleteBranch"],
      primary: true,
    });
  });

  it("another worktree has the branch: Checkout reads Open worktree (026)", () => {
    const a = run(slug, { branch: true, worktree: true });
    expect(a.checkout).toEqual({
      branch: "feature/1",
      menu: ["deleteBranch"],
      primary: true,
      worktree: true,
    });
    expect(run(slug, { branch: true }).checkout?.worktree).toBeUndefined();
  });

  it("checked out and no PR: Create pull request, Checkout stays with its menu", () => {
    const a = run(slug, { checkedOut: true });
    expect(a.primary).toEqual({ action: "createPullRequest" });
    expect(a.checkout).toEqual({ branch: "feature/1", menu: ["deleteBranch"] });
  });

  it("a draft: Publish, Open PR in more", () => {
    const a = run(slug, {
      checkedOut: true,
      prs: [pullRequest({ id: 7, isDraft: true })],
    });
    expect(a.primary).toEqual({ action: "publish", prId: 7 });
    expect(a.more).toEqual(["openPullRequest", "reload"]);
  });

  it("a published PR: Open PR with its id", () => {
    const a = run(slug, { branch: true, prs: [pullRequest({ id: 8 })] });
    expect(a.primary).toEqual({ action: "openPullRequest", prId: 8 });
    expect(a.checkout?.primary).toBeUndefined();
    expect(a.more).toEqual(["reload"]);
  });

  it("several PRs: the followed one of 010", () => {
    const old = pullRequest({ id: 1, publishedAt: "2026-11-01T10:00:00Z" });
    const fresh = pullRequest({ id: 2, publishedAt: "2026-11-10T10:00:00Z" });
    expect(run(slug, { branch: true, prs: [old, fresh] }).primary).toEqual({
      action: "openPullRequest",
      prId: 2,
    });
  });

  it("PRs linked but not known: no step that could duplicate one", () => {
    const base = cardOf(slug);
    const card = { ...base, pullRequestRefs: [{ repoId: "repo-1", id: 5 }] };
    const inputs = {
      card,
      process: processModelOf(slug),
      branchFacts: NO_BRANCH_FACTS,
    } as DetailsInputs;
    const track = buildTrack({
      card,
      process: inputs.process!,
      pullRequests: {
        mine: { status: "unknown" },
        linked: { status: "unknown" },
      },
      branches: NO_BRANCH_FACTS,
    });
    expect(buildActions(inputs, track).primary).toBeUndefined();
  });

  it("not listed: no primary, no checkout, only reload (See in Azure DevOps is the header's)", () => {
    expect(run(slug, { listed: false })).toEqual({
      more: ["reload"],
    });
  });

  it("a listed item's more has reload, never openWeb (See in Azure DevOps is the header's, 013)", () => {
    for (const o of [{}, { branch: true }, { checkedOut: true }]) {
      expect(run(slug, o).more).toContain("reload");
      expect(run(slug, o).more).not.toContain("openWeb");
    }
  });
});

describe("headerOverflow", () => {
  const both: ActionsModel = {
    primary: { action: "createPullRequest" },
    checkout: { branch: "feature/1", menu: ["deleteBranch"] },
    more: ["reload", "openWeb"],
  };

  it("wide: primary then Checkout, nothing moved", () => {
    expect(headerOverflow(both, false)).toEqual({ shown: ["primary", "checkout"], overflow: [] });
  });

  it("wide with only more: nothing shown", () => {
    expect(headerOverflow({ more: ["reload"] }, false)).toEqual({ shown: [], overflow: [] });
  });

  it("narrow with primary and Checkout: primary shown, Checkout and its menu moved", () => {
    expect(headerOverflow(both, true)).toEqual({
      shown: ["primary"],
      overflow: ["checkout", "deleteBranch"],
    });
  });

  it("narrow with Checkout as the next step: Checkout shown, nothing moved", () => {
    const a: ActionsModel = {
      checkout: { branch: "feature/1", menu: ["deleteBranch"], primary: true },
      more: ["reload", "openWeb"],
    };
    expect(headerOverflow(a, true)).toEqual({ shown: ["checkout"], overflow: [] });
  });

  it("narrow: never repeats an entry that more already has", () => {
    const a: ActionsModel = {
      primary: { action: "publish", prId: 7 },
      checkout: { branch: "feature/1", menu: ["deleteBranch"] },
      more: ["openPullRequest", "deleteBranch", "reload"],
    };
    expect(headerOverflow(a, true)).toEqual({ shown: ["primary"], overflow: ["checkout"] });
  });

  it("narrow with no buttons: both empty", () => {
    expect(headerOverflow({ more: ["reload"] }, true)).toEqual({ shown: [], overflow: [] });
  });
});
