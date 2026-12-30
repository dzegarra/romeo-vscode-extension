import { describe, expect, it } from "vitest";
import { MENU_FLAGS, flagKey, parseMenuTarget } from "../core/menu/target";
import {
  markLinkTargets,
  markMenuTargets,
  markPlannerCards,
  markReleaseCards,
  NO_TARGET,
} from "./contextMenu";

// A minimal stand-in for the DOM: the unit tests run in Node. The browser tests of the pages
// check the real elements (T015).
interface FakeEl {
  dataset: Record<string, string>;
}
const el = (dataset: Record<string, string>): FakeEl => ({ dataset });
const rootOf = (els: Record<string, FakeEl[]>) =>
  ({
    querySelectorAll: (selector: string) => els[selector] ?? [],
  }) as unknown as ParentNode;
const ctx = (e: FakeEl): Record<string, unknown> =>
  JSON.parse(e.dataset["vscodeContext"] ?? "null") as Record<string, unknown>;

describe("markMenuTargets (017 T005)", () => {
  it("a work item gets every key, with the flags of the host", () => {
    const row = el({ id: "24", level: "requirement", typeName: "Story" });
    markMenuTargets(rootOf({ "[data-id]": [row] }), {
      "workItem:24": { sameProject: true, canAddTask: true },
    });
    const c = ctx(row);
    expect(c).toMatchObject({
      adoKind: "workItem",
      adoId: 24,
      adoLevel: "requirement",
      adoTypeName: "Story",
      adoSameProject: true,
      adoCanAddTask: true,
      adoCanCheckout: false,
      adoHasWorkItem: true,
    });
    for (const key of Object.keys(NO_TARGET)) expect(c).toHaveProperty(key);
    for (const f of MENU_FLAGS) expect(c).toHaveProperty(flagKey(f));
  });

  it("without flags nothing is offered but what needs none; an unknown level is other", () => {
    const row = el({ id: "5", level: "nonsense" });
    markMenuTargets(rootOf({ "[data-id]": [row] }));
    expect(ctx(row)).toMatchObject({ adoLevel: "other", adoSameProject: false });
    expect(parseMenuTarget(ctx(row))).toEqual({
      kind: "workItem",
      id: 5,
      level: "other",
      typeName: "",
    });
  });

  it("a pull request keeps what its card says and takes the host's flags and work items", () => {
    const card = el({
      pr: "51",
      prKey: "repo-1/51",
      prOpen: "1",
      prMine: "1",
      prReady: "0",
      prItems: "24,x,25",
    });
    markMenuTargets(rootOf({ "[data-pr-key]": [card] }), {
      "pullRequest:repo-1/51": { canCheckout: true, prDraft: true },
    });
    expect(ctx(card)).toMatchObject({
      adoKind: "pullRequest",
      adoId: 51,
      adoKey: "repo-1/51",
      adoWorkItems: [24, 25],
      adoHasWorkItem: true,
      adoPrOpen: true,
      adoPrMine: true,
      adoPrDraft: true,
      adoPrReady: false,
      adoCanCheckout: true,
    });
  });

  it("a branch is found by repository and name, whatever the case of the repository", () => {
    const row = el({ branch: "feature/24-x", repoId: "Repo-1", workItem: "24" });
    markMenuTargets(rootOf({ "[data-branch]": [row] }), {
      "branch:repo-1/feature/24-x": { canRebase: true, defaultBranch: "main" },
    });
    expect(ctx(row)).toMatchObject({
      adoKind: "branch",
      adoRepoId: "Repo-1",
      adoBranch: "feature/24-x",
      adoWorkItem: 24,
      adoCanRebase: true,
      adoDefaultBranch: "main",
    });
    expect(parseMenuTarget(ctx(row))).toEqual({
      kind: "branch",
      repoId: "Repo-1",
      name: "feature/24-x",
      workItem: 24,
    });
  });

  it("an element without what identifies its target is left alone; an identical call writes nothing", () => {
    const bad = el({ id: "0" });
    const noRepo = el({ branch: "main" });
    const good = el({ id: "3" });
    const root = rootOf({ "[data-id]": [bad, good], "[data-branch]": [noRepo] });
    markMenuTargets(root);
    expect(bad.dataset["vscodeContext"]).toBeUndefined();
    expect(noRepo.dataset["vscodeContext"]).toBeUndefined();
    const first = good.dataset["vscodeContext"];
    markMenuTargets(root);
    expect(good.dataset["vscodeContext"]).toBe(first);
  });
});

describe("markLinkTargets (034 T008)", () => {
  const link = (dataset: Record<string, string>) => el(dataset);
  it("writes every key of a link, with planEditing", () => {
    const line = link({
      linkLine: "related",
      linkA: "10",
      linkB: "20",
      linkFrom: "10",
      linkTo: "20",
    });
    markLinkTargets(rootOf({ "[data-link-line]": [line] }), true);
    expect(ctx(line)).toEqual({
      plannerLink: "related",
      linkA: 10,
      linkB: 20,
      linkFrom: 10,
      linkTo: 20,
      planEditing: true,
    });
    markLinkTargets(rootOf({ "[data-link-line]": [line] }), false);
    expect(ctx(line)["planEditing"]).toBe(false);
  });
  it("skips an element without a full link (a roll-up writes none)", () => {
    const partial = link({ linkLine: "dependency", linkA: "1" });
    markLinkTargets(rootOf({ "[data-link-line]": [partial] }), true);
    expect(partial.dataset["vscodeContext"]).toBeUndefined();
  });
});

describe("markPlannerCards (035 Assign to…)", () => {
  const root = (cards: FakeEl[]) => rootOf({ "[data-card-id]": cards });
  it("writes the card, its state and its own id", () => {
    const card = el({ cardId: "7" });
    markPlannerCards(root([card]), { planEditing: true, pbiMode: true, picked: new Set() });
    expect(ctx(card)).toEqual({
      plannerCard: true,
      plannerCardIds: "7",
      planEditing: true,
      pbiMode: true,
    });
  });
  it("acts on the picked cards when the card is one of several", () => {
    const a = el({ cardId: "7" });
    const b = el({ cardId: "9" });
    const state = { planEditing: true, pbiMode: false, picked: new Set([7, 8]) };
    markPlannerCards(root([a, b]), state);
    expect(ctx(a)["plannerCardIds"]).toBe("7,8");
    expect(ctx(b)["plannerCardIds"]).toBe("9");
    expect(ctx(a)["pbiMode"]).toBe(false);
  });
});

describe("markReleaseCards (041 Move to another release…)", () => {
  it("writes a Feature or Epic card's level and whether it is finished", () => {
    const epic = el({ id: "3", planLevel: "group", planFinished: "false" });
    const done = el({ id: "4", planLevel: "card", planFinished: "true" });
    markReleaseCards(rootOf({ "[data-plan-level]": [epic, done] }), true);
    expect(ctx(epic)).toEqual({
      plannerParent: "group",
      plannerParentId: 3,
      plannerFinished: false,
      planEditing: true,
    });
    expect(ctx(done)["plannerFinished"]).toBe(true);
  });
});
