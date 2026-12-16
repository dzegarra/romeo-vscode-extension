import { describe, expect, it } from "vitest";
import { listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import { teamOf } from "../../../test/support/teamFixtures";
import type { ProjectSlug } from "../../../test/fixtures";
import { buildViewModel, type ViewModelInput } from "../myWork/viewModel";
import { groupCurrentSprints } from "../sprints/group";
import { buildSidebarViewModel, cardCount } from "./viewModel";
import { DEFAULT_PR_OPTIONS, type PrOptions } from "./prOptions";
import { NO_FILTERS } from "../../webview/protocol";
import { readRulesSettings } from "../rules/settings";

const SLUGS: ProjectSlug[] = ["basic", "agile", "scrum", "cmmi", "agile-custom"];
const clock = (ms: number) => new Date(ms).toISOString().slice(11, 16);
const ready = {
  kind: "ready" as const,
  connection: { org: "example-org", project: "My project" },
};

export function sidebarInput(
  slug: ProjectSlug,
  today = "2026-11-14",
  extra: Partial<ViewModelInput> = {},
): ViewModelInput {
  return {
    connection: ready,
    list: {
      kind: "ready",
      data: {
        list: listOf(slug),
        groups: groupCurrentSprints([teamOf(slug)]),
        process: processModelOf(slug),
        loadedAt: Date.UTC(2026, 10, 14, 14, 20),
      },
    },
    today,
    clock,
    ...extra,
  };
}

describe("buildSidebarViewModel wraps 004's view model (010 T009)", () => {
  it.each(SLUGS)(
    "%s: work.groups are 004's groups; Now and PRs load before the first read",
    (slug) => {
      const input = sidebarInput(slug);
      const base = buildViewModel(input);
      const vm = buildSidebarViewModel(input);
      // 004's groups, each card with the shared card model beside it (018).
      const bare = vm.work.groups.map((g) => ({
        ...g,
        cards: g.cards.map(({ card: _c, ...c }) => c),
        closed: g.closed.map(({ card: _c, ...c }) => c),
      }));
      expect(bare).toEqual(base.groups);
      expect(vm.now).toEqual({ queue: [], missing: [], loading: true, workingOn: [] });
      expect(vm.prs).toEqual({ reviews: { unknown: true }, mine: { unknown: true } });
      expect(vm.itemUrl).toBe(base.itemUrl);
      expect(vm.work.hiddenByFilters).toBe(0);
    },
  );

  it("a card with a higher revision by someone else carries the changed dot (004/FR-017)", () => {
    const input = sidebarInput("agile");
    const first = buildSidebarViewModel(input).work.groups[0]!.cards[0]!;
    const vm = buildSidebarViewModel({ ...input, changed: new Set([first.id]) });
    const cards = vm.work.groups.flatMap((g) => [...g.cards, ...g.closed]);
    expect(cards.filter((c) => c.changed).map((c) => c.id)).toEqual([first.id]);
  });

  it("036/FR-016: unsettled, the changed dot is left out and the model says so", () => {
    const input = sidebarInput("agile");
    const first = buildSidebarViewModel(input).work.groups[0]!.cards[0]!;
    const vm = buildSidebarViewModel({ ...input, changed: new Set([first.id]), settled: false });
    expect(vm.settled).toBe(false);
    expect(vm.work.groups.flatMap((g) => g.cards).some((c) => c.changed)).toBe(false);
  });

  it("viewState passes through unchanged (a connection state)", () => {
    const input = sidebarInput("agile", "2026-11-14", {
      connection: { kind: "signIn", org: "example-org" },
    });
    const vm = buildSidebarViewModel(input);
    expect(vm.viewState).toEqual(buildViewModel(input).viewState);
    expect(vm.work.groups).toEqual([]);
  });

  it("the banner passes through unchanged (throttled)", () => {
    const input = sidebarInput("scrum", "2026-11-14", {
      throttledUntil: Date.UTC(2026, 10, 14, 15, 0),
    });
    const vm = buildSidebarViewModel(input);
    expect(vm.banner).toEqual(buildViewModel(input).banner);
    expect(vm.banner?.kind).toBe("throttled");
  });
});

describe("tabs in the sidebar view model (010 T019)", () => {
  it("Agile: Work counts 004's cards", () => {
    const vm = buildSidebarViewModel(sidebarInput("agile"));
    expect(vm.tabs.work).toEqual({ count: 4, highlight: false, label: "Work, 4 items" });
    // Not read yet: the tabs are drawn without a number (FR-003).
    expect(vm.tabs.now).toEqual({ highlight: false, label: "Now" });
    expect(vm.tabs.prs).toEqual({ highlight: false, label: "PRs" });
  });

  it.each(SLUGS)("%s: Work counts every card listed, closed included", (slug) => {
    const vm = buildSidebarViewModel(sidebarInput(slug));
    const cards = vm.work.groups.flatMap((g) => [...g.cards, ...g.closed]);
    expect(vm.tabs.work.count).toBe(cards.length);
  });
});

describe("search and filters in the sidebar view model (010 T030, FR-010)", () => {
  const ids = (vm: ReturnType<typeof buildSidebarViewModel>) =>
    vm.work.groups.flatMap((g) => [...g.cards, ...g.closed]).map((c) => c.id);

  it("CMMI: a search on an id leaves one card; the Work count follows", () => {
    const vm = buildSidebarViewModel({ ...sidebarInput("cmmi"), search: "41" });
    expect(ids(vm)).toEqual([41]);
    expect(vm.tabs.work.count).toBe(1);
    expect(vm.work.groups[0]!.cards.map((c) => c.state.category)).toEqual(["Proposed"]);
    expect(vm.work.groups[0]!.header).toEqual(
      buildViewModel(sidebarInput("cmmi")).groups[0]!.header,
    );
  });

  it("CMMI: hiding the Proposed state: no not-started card, the badge 1, 2 hidden by filters", () => {
    const vm = buildSidebarViewModel({
      ...sidebarInput("cmmi"),
      filters: { ...NO_FILTERS, hiddenStates: ["Proposed"] },
    });
    expect(vm.work.groups[0]!.cards.map((c) => c.state.category)).not.toContain("Proposed");
    expect(vm.work.filters?.hiddenInUse).toBe(1);
    expect(vm.work.hiddenByFilters).toBe(2);
    expect(vm.work.groups[0]!.hiddenCount).toBe(2); // the hidden count of the sprint (FR-010)
  });

  it("every card of a sprint hidden by the filters: the group stays with its hidden count", () => {
    const vm = buildSidebarViewModel({
      ...sidebarInput("basic"),
      filters: { ...NO_FILTERS, hiddenTypes: ["Issue"] },
    });
    expect(vm.work.groups).toHaveLength(1);
    expect(vm.work.groups[0]!.cards).toEqual([]);
    expect(vm.work.groups[0]!.hiddenCount).toBe(3);
    expect(vm.work.hiddenByFilters).toBe(3);
  });

  it("a search that matches nothing leaves no group", () => {
    const vm = buildSidebarViewModel({ ...sidebarInput("scrum"), search: "no such thing" });
    expect(vm.work.groups).toEqual([]);
    expect(vm.tabs.work.count).toBe(0);
  });

  it.each([undefined, "x"])(
    "a sprint with no card of the user's has no group (search %s)",
    (search) => {
      const input = sidebarInput("agile");
      const empty = { ...input.list } as typeof input.list & { kind: "ready" };
      const list = {
        ...empty,
        data: {
          ...empty.data,
          list: {
            groups: empty.data.list.groups.map((g) => ({
              ...g,
              cards: { open: [], closed: [] },
              other: { open: [], closed: [] },
            })),
          },
        },
      };
      const vm = buildSidebarViewModel({ ...input, list, ...(search ? { search } : {}) });
      expect(vm.work.groups).toEqual([]);
    },
  );

  it("the revealed item passes the filters and the search", () => {
    const vm = buildSidebarViewModel({
      ...sidebarInput("cmmi"),
      search: "zzz",
      filters: { ...NO_FILTERS, hiddenStates: ["Proposed"] },
      revealId: 40,
    });
    expect(ids(vm)).toEqual([40]);
  });

  it.each(SLUGS)("%s: the filter panel offers the values present", (slug) => {
    const vm = buildSidebarViewModel(sidebarInput(slug));
    expect(vm.work.filters?.groups.type.length).toBeGreaterThan(0);
    expect(vm.work.filters?.groups.state.length).toBeGreaterThan(0);
  });
});

describe("019 T010: PR status, priority and waiting in the filter panel", () => {
  it("PR facts not read: no PR group; read: the cards' chip states and No PR, counted", () => {
    expect(
      buildSidebarViewModel(sidebarInput("agile")).work.filters?.groups.prStatus,
    ).toBeUndefined();
    const vm = buildSidebarViewModel({ ...sidebarInput("agile"), ...recordedFacts("agile") });
    const group = vm.work.filters?.groups.prStatus ?? [];
    expect(group.length).toBeGreaterThan(0);
    expect(group.reduce((n, v) => n + (v.count ?? 0), 0)).toBeLessThanOrEqual(
      cardCount(vm.work.groups),
    );
  });

  it("hiding a PR status hides its cards and counts them in the group's hidden count", () => {
    const facts = recordedFacts("agile");
    const all = buildSidebarViewModel({ ...sidebarInput("agile"), ...facts });
    const value = all.work.filters!.groups.prStatus![0]!;
    const vm = buildSidebarViewModel({
      ...sidebarInput("agile"),
      ...facts,
      filters: { ...NO_FILTERS, hiddenPrStatuses: [value.value] },
    });
    expect(vm.work.hiddenByFilters).toBe(value.count);
    expect(vm.work.groups.reduce((n, g) => n + (g.hiddenCount ?? 0), 0)).toBe(value.count);
  });

  it("the Priority group follows the setting", () => {
    expect(buildSidebarViewModel(sidebarInput("scrum")).work.filters!.groups.priority).toEqual([]);
    const vm = buildSidebarViewModel(
      sidebarInput("scrum", "2026-11-14", { priorityField: "Example.Priority" }),
    );
    expect(vm.work.filters!.groups.priority.map((v) => v.value)).toEqual(["none"]);
  });

  it("CMMI: Waiting and Duplicates groups come from the links", () => {
    const g = buildSidebarViewModel(sidebarInput("cmmi")).work.filters!.groups;
    expect(g.waiting.map((v) => v.value)).toEqual(["open", "none"]);
    expect(g.duplicates.map((v) => v.value)).toEqual(["duplicates"]);
  });
});

describe("search hints in the view model", () => {
  it("CMMI: from the list", () => {
    const hints = buildSidebarViewModel(sidebarInput("cmmi")).work.searchHints!;
    expect(hints[0]).toBe("#36");
    expect(hints).toHaveLength(2);
  });
});

// ---- Slice B (010 T049): the Now and PRs tabs on the five fixtures and the recorded seed (T036).
import {
  PR_SLUGS,
  R1,
  recordedAnswers,
  recordedEvaluations,
  recordedThreads,
  type PrSlug,
} from "../../../test/support/pullRequestFixtures";
import { ME } from "../../../test/support/myWorkFixtures";
import { allCards } from "../../store/sidebarFacts";
import type { PullRequestAnswer } from "../answers";
import { prKey, toFact } from "../pullRequests/facts";
import { reviewFacts } from "../reviews/reviews";
import {
  known,
  UNKNOWN,
  type BranchFacts,
  type PullRequestFacts,
  type ReviewFacts,
} from "./inputs";
import { AS_OF, branchFacts, pullRequest, review } from "./testing/facts";

function recordedFacts(slug: PrSlug): { pullRequests: PullRequestFacts; reviews: ReviewFacts } {
  const all = recordedAnswers(slug);
  const fact = (pr: PullRequestAnswer) =>
    toFact(
      pr,
      {
        evaluations: recordedEvaluations(slug, pr.pullRequestId),
        threads: recordedThreads(slug, pr.pullRequestId),
      },
      ME,
      [],
    );
  const active = all.filter((p) => p.status === "active");
  const byKey = new Map(active.map((p) => [prKey(p.repository.id, p.pullRequestId), fact(p)]));
  return {
    pullRequests: {
      mine: known(all.filter((p) => p.createdBy.id === ME).map(fact), AS_OF),
      linked: known({}, AS_OF),
    },
    reviews: { waiting: reviewFacts(known({ prs: active }, AS_OF), ME, (k) => byKey.get(k)) },
  };
}

const branchOf = (title: string, slug: PrSlug) =>
  recordedAnswers(slug)
    .find((p) => p.title === title)
    ?.sourceRefName.replace(`refs/heads/sidebar/${R1[slug]}-`, "");

describe("the Now and PRs tabs (010 T049, story 2, FR-012)", () => {
  it("not connected or no list: no Now and no PRs", () => {
    const vm = buildSidebarViewModel({ ...sidebarInput("scrum"), list: { kind: "loading" } });
    expect(vm.now).toBeUndefined();
    expect(vm.prs).toBeUndefined();
  });

  it.each(PR_SLUGS)(
    "%s: the queue in verb order; reviews required first; drafts and auto-complete never",
    (slug) => {
      const vm = buildSidebarViewModel({
        ...sidebarInput(slug),
        ...recordedFacts(slug),
        prOptions: { ...DEFAULT_PR_OPTIONS, includeOptional: true },
        branches: branchFacts({ deletable: known([{ repoId: "r", branch: "b" }], AS_OF) }),
      });
      const queue = vm.now!.queue;
      const verbs = queue.map((e) => e.verb);
      const order = ["review", "unblock", "finish", "ship", "clean"];
      expect(verbs).toEqual(verbs.slice().sort((a, b) => order.indexOf(a) - order.indexOf(b)));
      const branches = queue.map((e) =>
        e.subject.kind === "pr" ? [e.verb, branchOf(e.subject.card.title, slug)] : [e.verb],
      );
      expect(branches.slice(0, 2)).toEqual([
        ["review", "review-required"],
        ["review", "review-optional"],
      ]);
      expect(branches).toContainEqual(["unblock", "waiting-author"]);
      expect(branches).toContainEqual(["unblock", "ci-fail"]);
      expect(branches).toContainEqual(["ship", "ship"]);
      expect(branches.map((b) => b[1])).not.toContain("draft");
      expect(branches.map((b) => b[1])).not.toContain("auto-complete");
      expect(verbs.at(-1)).toBe("clean");
      expect(vm.now!.missing).toEqual([]);
      // The count is the queue without clean (story 2.4).
      expect(vm.tabs.now!.count).toBe(queue.length - 1);
      // Each subject once (story 2.6).
      expect(new Set(queue.map((e) => e.key)).size).toBe(queue.length);
    },
  );

  it("scrum: the PRs tab lists the reviews with their waiting time, then mine", () => {
    const vm = buildSidebarViewModel({
      ...sidebarInput("scrum", "2026-11-18"),
      ...recordedFacts("scrum"),
      prOptions: { ...DEFAULT_PR_OPTIONS, includeOptional: true, completedPeriod: "fortnight" },
    });
    const { reviews, mine } = vm.prs!;
    if (!("cards" in reviews) || !("cards" in mine)) throw new Error("sections expected");
    expect(reviews.title).toBe("Waiting for your review");
    expect(reviews.cards.map((c) => [c.required, c.mine, c.author])).toEqual([
      [true, false, "User 2"],
      [false, false, "User 2"],
    ]);
    expect(reviews.cards[0]!.waitedDays).toBeGreaterThan(0);
    expect(mine.title).toBe("My pull requests");
    expect(mine.cards.every((c) => c.mine)).toBe(true);
    // Need attention first (020 FR-014); completed last.
    expect(mine.cards[0]!.next ?? mine.cards[0]!.ciFailed).toBeTruthy();
    expect(mine.cards.at(-1)!.completed).toBe(true);
    expect(vm.tabs.prs).toMatchObject({ reviews: 2, highlight: true });
  });

  it("the optional reviews stay hidden unless the option is on, and are counted (020 FR-005)", () => {
    const vm = buildSidebarViewModel({
      ...sidebarInput("scrum", "2026-11-18"),
      ...recordedFacts("scrum"),
    });
    const { reviews } = vm.prs!;
    if (!("cards" in reviews)) throw new Error("section expected");
    expect(reviews.cards.map((c) => c.required)).toEqual([true]);
    expect(reviews.hiddenOptional).toBe(1);
  });

  it("the Now tab leaves the optional reviews out unless the option is on (022 FR-015)", () => {
    const pr = (vm: ReturnType<typeof buildSidebarViewModel>) =>
      vm.now!.queue.flatMap((e) => (e.subject.kind === "pr" ? [e.subject.card] : []));
    const base = { ...sidebarInput("scrum", "2026-11-18"), ...recordedFacts("scrum") };
    const off = pr(buildSidebarViewModel(base));
    const on = pr(
      buildSidebarViewModel({
        ...base,
        prOptions: { ...DEFAULT_PR_OPTIONS, includeOptional: true },
      }),
    );
    expect(off.filter((c) => !c.mine && !c.required)).toEqual([]);
    expect(on.filter((c) => !c.mine && !c.required).length).toBeGreaterThan(0);
  });

  it("the PRs tab marks the cards whose branch is checked out here or in a worktree (019b FR-005)", () => {
    const mineHere = pullRequest({
      id: 1,
      key: "repo-a/1",
      repoId: "repo-a",
      sourceBranch: "feature/pay",
    });
    const mineTree = pullRequest({
      id: 2,
      key: "repo-a/2",
      repoId: "repo-a",
      sourceBranch: "feature/tree",
    });
    const other = pullRequest({
      id: 3,
      key: "repo-b/3",
      repoId: "repo-b",
      sourceBranch: "feature/pay",
    });
    const vm = buildSidebarViewModel({
      ...sidebarInput("scrum", "2026-11-18"),
      pullRequests: { mine: known([mineHere, mineTree, other], AS_OF), linked: UNKNOWN },
      branches: branchFacts({
        current: known({ repoId: "repo-a", branch: "feature/pay" }, AS_OF),
        worktrees: known([{ repoId: "repo-a", branch: "feature/tree", path: "/w" }], AS_OF),
      }),
    });
    const mine = vm.prs!.mine;
    if (!("cards" in mine)) throw new Error("section expected");
    const kinds = Object.fromEntries(mine.cards.map((c) => [c.id, c.card.hereKind]));
    expect(kinds).toEqual({ 1: "current", 2: "worktree", 3: undefined });
  });

  it("a failed source: its section says so, the queue lists it as missing, no Now count", () => {
    const facts = recordedFacts("agile");
    const vm = buildSidebarViewModel({
      ...sidebarInput("agile"),
      ...facts,
      reviews: { waiting: { status: "failed", reason: "network" } },
      branches: branchFacts(),
    });
    expect(vm.prs!.reviews).toEqual({ failed: "Couldn't load reviews" });
    expect(vm.now!.missing).toEqual(["reviews"]);
    expect(vm.now!.queue.some((e) => e.verb === "review")).toBe(false);
    expect(vm.tabs.now!.count).toBeUndefined();
  });

  it("the branches line has no Retry while the PR list is its cause (019 FR-011)", () => {
    const facts = recordedFacts("agile");
    const down = { status: "failed", reason: "server" } as const;
    const fail = (mine: PullRequestFacts["mine"], deletable: BranchFacts["deletable"]) =>
      buildSidebarViewModel({
        ...sidebarInput("agile"),
        ...facts,
        pullRequests: { ...facts.pullRequests, mine },
        branches: branchFacts({ deletable }),
      }).now!;
    // The refs failed on their own: Retry is offered (no noRetry).
    const alone = fail(facts.pullRequests.mine, down);
    expect(alone.missing).toEqual(["branches"]);
    expect(alone.noRetry).toBeUndefined();
    // The PR list failed, so the branches could not be read: its Retry would read nothing new.
    const caused = fail(down, down);
    expect(caused.missing).toEqual(["pullRequests", "branches"]);
    expect(caused.noRetry).toEqual(["branches"]);
    // Branches not missing: nothing to hold back.
    expect(fail(down, known([], AS_OF)).noRetry).toBeUndefined();
  });

  it("unknown branches (no repository open): no clean row, no failure line, the count stands", () => {
    const vm = buildSidebarViewModel({ ...sidebarInput("cmmi"), ...recordedFacts("cmmi") });
    expect(vm.now!.missing).toEqual([]);
    expect(vm.now!.queue.some((e) => e.verb === "clean")).toBe(false);
    expect(vm.tabs.now!.count).toBe(vm.now!.queue.length);
  });

  it("finish: my card whose PR is merged and tasks closed is listed with 004's card", () => {
    const base = sidebarInput("scrum");
    if (base.list.kind !== "ready") throw new Error("ready");
    const list = base.list.data.list;
    const card = list.groups[0]!.cards.open.find((c) => c.category === "Proposed")!;
    const merged = recordedAnswers("scrum").find((p) => p.sourceRefName.endsWith("finish-first"))!;
    const key = prKey(merged.repository.id, merged.pullRequestId);
    const patched = {
      ...list,
      groups: list.groups.map((g, i) =>
        i !== 0
          ? g
          : {
              ...g,
              cards: {
                ...g.cards,
                open: g.cards.open.map((c) =>
                  c.id === card.id
                    ? {
                        ...c,
                        rows: [],
                        pullRequestRefs: [
                          { repoId: merged.repository.id, id: merged.pullRequestId },
                        ],
                      }
                    : c,
                ),
              },
            },
      ),
    };
    const facts = recordedFacts("scrum");
    const vm = buildSidebarViewModel({
      ...base,
      list: { ...base.list, data: { ...base.list.data, list: patched } },
      ...facts,
      pullRequests: {
        ...facts.pullRequests,
        linked: known({ [key]: toFact(merged, undefined, ME, [card.id]) }, AS_OF),
      },
      branches: branchFacts(),
    });
    const finish = vm.now!.queue.filter((e) => e.verb === "finish");
    expect(finish.map((e) => [e.key, e.reason])).toEqual([
      [`wi:${card.id}`, "PR merged · every task closed"],
    ]);
    expect(finish[0]!.subject.kind === "workItem" && finish[0]!.subject.card.title).toBe(
      card.title,
    );
    // The same item on this branch is drawn once, in the queue (019 US4).
    const here = buildSidebarViewModel({
      ...base,
      list: { ...base.list, data: { ...base.list.data, list: patched } },
      ...facts,
      pullRequests: {
        ...facts.pullRequests,
        linked: known({ [key]: toFact(merged, undefined, ME, [card.id]) }, AS_OF),
      },
      branches: branchFacts({
        current: known({ repoId: "repo-1", branch: `bug_${card.id}` }, AS_OF),
      }),
    });
    expect(here.now!.queue.some((e) => e.key === `wi:${card.id}`)).toBe(true);
    expect(here.now!.workingOn.map((c) => c.id)).not.toContain(card.id);
  });

  it("unknown PRs and reviews before their first read: the sections are unknown, not empty", () => {
    const vm = buildSidebarViewModel({
      ...sidebarInput("basic"),
      pullRequests: { mine: UNKNOWN, linked: UNKNOWN },
      reviews: { waiting: known([], AS_OF) },
    });
    expect(vm.prs!.mine).toEqual({ unknown: true });
    expect(vm.now!.loading).toBe(true);
    expect(vm.now!.missing).toEqual([]);
    expect(vm.tabs.now!.count).toBeUndefined();
  });
});

describe("overdue reviews follow the user's setting (romeo-azdo.reviews.overdueAfterDays)", () => {
  // Scrum's required review was published on the 12th; on the 18th it has waited about 4 working days.
  const reviewsAt = (days: number | undefined) => {
    const vm = buildSidebarViewModel({
      ...sidebarInput("scrum", "2026-11-18"),
      ...recordedFacts("scrum"),
      ...(days === undefined ? {} : { reviewOverdueDays: days }),
    });
    const s = vm.prs!.reviews;
    if (!("cards" in s)) throw new Error("section expected");
    return s.cards[0]!;
  };
  it("default 2 working days: overdue, clock full", () => {
    const c = reviewsAt(undefined);
    expect(c.overdue).toBe(true);
    expect(c.clock).toMatchObject({ pct: 100, tone: "overdue" });
  });
  it("a longer threshold than the wait: not overdue; the box counts none", () => {
    expect(reviewsAt(7).overdue).toBe(false);
    expect(reviewsAt(7).clock?.tone).not.toBe("overdue");
  });
  it("0 turns it off: no clock", () => {
    const c = reviewsAt(0);
    expect(c.overdue).toBe(false);
    expect(c.clock).toBeUndefined();
  });
});

describe("the track and Working on in the view model (010 T059, story 3)", () => {
  const cardsOf = (slug: ProjectSlug) => allCards(listOf(slug));
  const workCards = (vm: ReturnType<typeof buildSidebarViewModel>) =>
    vm.work.groups.flatMap((g) => [...g.cards, ...g.closed]);

  it.each(SLUGS)(
    "%s: every card of the Work tab has a track once the linked PRs are known",
    (slug) => {
      const vm = buildSidebarViewModel({
        ...sidebarInput(slug),
        pullRequests: { mine: known([], AS_OF), linked: known({}, AS_OF) },
        reviews: { waiting: known([], AS_OF) },
      });
      const cards = workCards(vm);
      expect(cards.length).toBeGreaterThan(0);
      for (const c of cards) expect(c.card?.itemTrack.prs).toBeInstanceOf(Array);
    },
  );

  it("no track before the first read of the linked PRs", () => {
    const vm = buildSidebarViewModel(sidebarInput("agile"));
    expect(workCards(vm).every((c) => c.card?.itemTrack.notKnown === true)).toBe(true);
  });

  it.each(SLUGS)("%s: Working on lists this window's items first, then the worktrees'", (slug) => {
    const [a, b] = cardsOf(slug).filter((c) => !c.notAssignedToMe && c.branchRefs.length === 0);
    const vm = buildSidebarViewModel({
      ...sidebarInput(slug),
      pullRequests: { mine: known([], AS_OF), linked: known({}, AS_OF) },
      reviews: { waiting: known([], AS_OF) },
      branches: branchFacts({
        current: known({ repoId: "repo-1", branch: `bug_${a!.id}` }, AS_OF),
        worktrees: known([{ repoId: "repo-1", branch: `feature/${b!.id}-x`, path: "/wt" }], AS_OF),
      }),
    });
    expect(vm.now!.workingOn.map((c) => [c.id, c.workingOn])).toEqual([
      [a!.id, "here"],
      [b!.id, "worktree"],
    ]);
    expect(vm.now!.workingOn.every((c) => c.card !== undefined)).toBe(true);
    // In the Work tab they stay in place, marked.
    const marked = workCards(vm).filter((c) => c.workingOn);
    expect(marked.find((c) => c.id === a!.id)?.workingOn).toBe("here");
    expect(marked.find((c) => c.id === b!.id)?.workingOn).toBe("worktree");
    expect(marked).toHaveLength(2);
  });

  it("no repository open: nothing is being worked on", () => {
    const vm = buildSidebarViewModel({
      ...sidebarInput("agile"),
      pullRequests: { mine: known([], AS_OF), linked: known({}, AS_OF) },
      reviews: { waiting: known([], AS_OF) },
      branches: branchFacts(),
    });
    expect(vm.now!.workingOn).toEqual([]);
  });

  it("a state filter does not hide an item being worked on (story 4.5)", () => {
    const a = cardsOf("agile").find((c) => c.category === "InProgress" && !c.notAssignedToMe)!;
    const input = {
      ...sidebarInput("agile"),
      pullRequests: { mine: known([], AS_OF), linked: known({}, AS_OF) },
      reviews: { waiting: known([], AS_OF) },
      branches: branchFacts({
        current: known({ repoId: "repo-1", branch: `bug_${a.id}` }, AS_OF),
      }),
      filters: {
        ...NO_FILTERS,
        hiddenStates: [a.state],
      },
      workingOnSettings: { ignoreFilters: true, showWorktrees: true, includeLinked: true },
    };
    expect(workCards(buildSidebarViewModel(input)).map((c) => c.id)).toContain(a.id);
    // The default: the filters apply to working-on cards like the rest.
    expect(
      workCards(buildSidebarViewModel({ ...input, workingOnSettings: undefined })).map((c) => c.id),
    ).not.toContain(a.id);
    expect(
      workCards(buildSidebarViewModel({ ...input, branches: branchFacts() })).map((c) => c.id),
    ).not.toContain(a.id);
  });

  describe("working on settings (019 FR-005..007)", () => {
    const a = cardsOf("agile").find((c) => c.category === "InProgress" && !c.notAssignedToMe)!;
    const pr = pullRequest({ sourceBranch: "refs/heads/topic", workItemIds: [a.id] });
    const base = {
      ...sidebarInput("agile"),
      pullRequests: { mine: known([pr], AS_OF), linked: known({}, AS_OF) },
      reviews: { waiting: known([], AS_OF) },
      branches: branchFacts({ current: known({ repoId: "repo-1", branch: "topic" }, AS_OF) }),
      filters: { ...NO_FILTERS, hiddenStates: [a.state] },
      workingOnSettings: { ignoreFilters: true, showWorktrees: true, includeLinked: true },
    };
    const ids = (vm: ReturnType<typeof buildSidebarViewModel>) => workCards(vm).map((c) => c.id);

    it("a here item found by its PR's source branch stays listed with its state hidden", () => {
      const vm = buildSidebarViewModel(base);
      expect(ids(vm)).toContain(a.id);
      expect(workCards(vm).find((c) => c.id === a.id)?.workingOn).toBe("here");
    });

    it("ignoreFilters off (the default): it is filtered like the rest", () => {
      const settings = { ignoreFilters: false, showWorktrees: true, includeLinked: true };
      expect(ids(buildSidebarViewModel({ ...base, workingOnSettings: settings }))).not.toContain(
        a.id,
      );
      expect(ids(buildSidebarViewModel({ ...base, workingOnSettings: undefined }))).not.toContain(
        a.id,
      );
    });

    it("showWorktrees off: no card is marked worktree", () => {
      const input = {
        ...base,
        filters: NO_FILTERS,
        branches: branchFacts({
          current: known({ repoId: "repo-1", branch: "main" }, AS_OF),
          worktrees: known([{ repoId: "repo-1", branch: "topic", path: "/wt" }], AS_OF),
        }),
      };
      expect(workCards(buildSidebarViewModel(input)).find((c) => c.id === a.id)?.workingOn).toBe(
        "worktree",
      );
      const off = buildSidebarViewModel({
        ...input,
        workingOnSettings: { ignoreFilters: true, showWorktrees: false, includeLinked: true },
      });
      expect(workCards(off).some((c) => c.workingOn === "worktree")).toBe(false);
      expect(off.now!.workingOn).toEqual([]);
    });

    it("includeLinked off: the PR match is gone", () => {
      const vm = buildSidebarViewModel({
        ...base,
        filters: NO_FILTERS,
        workingOnSettings: { ignoreFilters: true, showWorktrees: true, includeLinked: false },
      });
      expect(workCards(vm).find((c) => c.id === a.id)?.workingOn).toBeUndefined();
    });
  });
});

describe("009's write slice in the sidebar: updated since your vote, reviewed recently", () => {
  const T = "2026-11-16T12:00:00Z";

  it("a review updated since my vote says so on its card and in the queue", () => {
    const pr = pullRequest({ mine: false, author: "User 2", id: 100 });
    const vm = buildSidebarViewModel({
      ...sidebarInput("scrum"),
      ...recordedFacts("scrum"),
      reviews: { waiting: known([review({ pr, required: true, updatedSinceVote: true })], T) },
    });
    const section = vm.prs!.reviews;
    if (!("cards" in section)) throw new Error("known");
    expect(section.cards[0]).toMatchObject({ updatedSinceVote: true });
    expect(vm.now!.queue[0]!.reason).toBe("Updated since your vote");
  });

  it("the history: under Reviewed in the reviews box by the period, my vote said after the fact, newest first", () => {
    const done = pullRequest({ mine: false, author: "User 2", id: 7, status: "completed" });
    const open = pullRequest({ mine: false, author: "User 2", id: 8 });
    const old = pullRequest({ mine: false, author: "User 2", id: 9, status: "completed" });
    const input = (reviewedPeriod: PrOptions["reviewedPeriod"]) =>
      buildSidebarViewModel({
        ...sidebarInput("scrum", "2026-11-16"),
        ...recordedFacts("scrum"),
        prOptions: { ...DEFAULT_PR_OPTIONS, reviewedPeriod },
        reviews: {
          waiting: known([], T),
          reviewed: known(
            [
              { pr: done, vote: 10, at: new Date(2026, 10, 14, 12).toISOString() },
              { pr: open, vote: -5, at: new Date(2026, 10, 16, 6).toISOString() },
              { pr: old, vote: 10, at: new Date(2026, 9, 20).toISOString() },
            ],
            T,
          ),
        },
      });
    const reviewedOf = (reviewedPeriod: PrOptions["reviewedPeriod"]) => {
      const vm = input(reviewedPeriod);
      const section = vm.prs!.reviews;
      if (!("cards" in section)) throw new Error("known");
      return section.reviewed?.map((c) => c.id);
    };
    const vm = input("fortnight");
    expect(vm.prs!.options).toEqual({ ...DEFAULT_PR_OPTIONS, reviewedPeriod: "fortnight" });
    const section = vm.prs!.reviews;
    if (!("cards" in section)) throw new Error("known");
    expect(section.reviewed?.map((c) => [c.id, c.vote])).toEqual([
      [8, { label: "You are waiting for the author", kind: "wait" }],
      [7, { label: "You approved", kind: "approve" }],
    ]);
    expect(reviewedOf("hidden")).toBeUndefined();
    expect(reviewedOf("active")).toEqual([8]);
    expect(reviewedOf("week")).toEqual([8, 7]);
    // Now is noon on the 16th: only the PR voted that morning is within 24 h.
    expect(reviewedOf("day")).toEqual([8]);
  });

  it("unknown, failed or empty history: no section at all (constitution II)", () => {
    for (const reviewed of [
      undefined,
      { status: "unknown" } as const,
      { status: "failed", reason: "network" } as const,
      known([], T),
    ]) {
      const vm = buildSidebarViewModel({
        ...sidebarInput("scrum"),
        ...recordedFacts("scrum"),
        reviews: { waiting: known([], T), ...(reviewed ? { reviewed } : {}) },
      });
      const section = vm.prs!.reviews;
      if (!("cards" in section)) throw new Error("known");
      expect(section.reviewed).toBeUndefined();
    }
  });
});

describe("the cards of the Work tab (018 T010, FR-001)", () => {
  const all = (vm: ReturnType<typeof buildSidebarViewModel>) =>
    vm.work.groups.flatMap((g) => [...g.cards, ...g.closed]);

  it.each(SLUGS)("%s: no state sections; in progress first, then proposed, closed last", (slug) => {
    const vm = buildSidebarViewModel(sidebarInput(slug));
    for (const g of vm.work.groups) {
      expect(g).not.toHaveProperty("sections");
      const rank = ["InProgress", "Proposed", "Resolved", "Unknown"];
      const ranks = g.cards.map((c) => rank.indexOf(c.state.category));
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
      expect(g.closed.every((c) => ["Completed", "Removed"].includes(c.state.category))).toBe(true);
    }
  });

  it.each(SLUGS)("%s: every card carries the shared card model from the process data", (slug) => {
    const vm = buildSidebarViewModel(sidebarInput(slug));
    for (const c of all(vm)) {
      expect(c.card).toMatchObject({ workItem: c.id, type: c.type.name, state: c.state.name });
      // The linked pull requests are not read: nothing reached, nothing said.
      expect(c.card!.itemTrack.next).toBeUndefined();
    }
  });

  it("the item track of an unread card is notKnown, with no next step", () => {
    const vm = buildSidebarViewModel(sidebarInput("agile"));
    for (const c of all(vm)) {
      expect(c.card!.itemTrack).toMatchObject({
        prs: [],
        open: 0,
        merged: 0,
        more: 0,
        notKnown: true,
      });
      expect(c.card!.itemTrack.next).toBeUndefined();
    }
  });

  it("the item track is built once the linked PRs are known: the store holds none, no tracks", () => {
    const vm = buildSidebarViewModel({
      ...sidebarInput("agile"),
      pullRequests: { mine: known([], AS_OF), linked: known({}, AS_OF) },
    });
    for (const c of all(vm)) {
      expect(c.card!.itemTrack.prs).toEqual([]);
    }
  });

  it("the team badge only with two or more followed teams; the priority only by the setting", () => {
    const one = buildSidebarViewModel(sidebarInput("agile"));
    expect(all(one).every((c) => c.card!.team === undefined)).toBe(true);
    expect(all(one).every((c) => c.card!.priority === undefined)).toBe(true);
    const field = "Example.Priority";
    const base = sidebarInput("agile");
    if (base.list.kind !== "ready") throw new Error("ready expected");
    const { list } = base.list.data;
    const withField = {
      ...list,
      groups: list.groups.map((g) => ({
        ...g,
        teams: [...g.teams, { id: "team-2", name: "Team 2" }],
        cards: {
          open: g.cards.open.map((c) => ({ ...c, fields: { ...c.fields, [field]: 2 } })),
          closed: g.cards.closed,
        },
      })),
    };
    const input = {
      ...base,
      list: { ...base.list, data: { ...base.list.data, list: withField } },
      priorityField: field,
    };
    const vm = buildSidebarViewModel(input);
    const open = vm.work.groups.flatMap((g) => g.cards);
    expect(open.length).toBeGreaterThan(0);
    expect(open.every((c) => c.card!.priority === "2")).toBe(true);
    expect(open.every((c) => c.card!.team !== undefined)).toBe(true);
    expect(
      buildSidebarViewModel({ ...input, priorityField: "" })
        .work.groups.flatMap((g) => g.cards)
        .some((c) => c.card!.priority),
    ).toBe(false);
  });
});

describe("the review notes of a review card (020 story 4)", () => {
  const T = "2026-11-16T12:00:00Z";
  const bug = processModelOf("scrum").bugTypes[0]!;
  const level = (id: string, types: string[]) => ({
    id,
    name: id,
    rank: 1,
    kind: "requirement" as const,
    types,
    hidden: false,
  });
  const read = (id: number, type: string) => ({
    status: "read" as const,
    id,
    title: `Item ${id}`,
    type,
    state: "New",
  });

  it("verify holds the requirement and bug items among the linked ones; tasks and unknown types are left out", () => {
    const pr = pullRequest({
      mine: false,
      author: "User 2",
      id: 100,
      workItemIds: [15, 12, 13, 14, 12, 99],
      review: { approvalCompletes: true, myComments: { open: 2 } },
      autoComplete: true,
    });
    const base = sidebarInput("scrum");
    if (base.list.kind !== "ready") throw new Error("ready");
    const vm = buildSidebarViewModel({
      ...base,
      list: {
        ...base.list,
        data: {
          ...base.list.data,
          backlogs: new Map([
            ["t1", { levels: [level("Microsoft.RequirementCategory", ["Req type"])] } as never],
            ["t2", { levels: [level("Custom.abc", ["Portfolio type"])] } as never],
          ]),
        },
      },
      linkedItems: new Map([
        [12, read(12, "Req type")],
        [13, read(13, bug)],
        [14, read(14, "Other type")],
        [15, read(15, "Portfolio type")],
        [16, read(16, "Req type")],
      ]),
      reviews: { waiting: known([review({ pr, required: true })], T) },
    });
    const section = vm.prs!.reviews;
    if (!("cards" in section)) throw new Error("known");
    expect(section.cards[0]!.verify).toEqual([12, 13]);
    expect(section.cards[0]!.reviewNotes).toEqual({
      completes: true,
      myComments: { open: 2 },
      autoComplete: true,
    });
  });
});

describe("buildSidebarViewModel: team rule alerts (025 US1)", () => {
  const off = readRulesSettings(() => undefined);
  const on = (patch: Record<string, unknown>) =>
    readRulesSettings((k) => ({ noTasksWhenStarted: true, ...patch })[k]);
  const cardsOf = (vm: ReturnType<typeof buildSidebarViewModel>) =>
    vm.work.groups.flatMap((g) => [...g.cards, ...g.closed]);

  it.each(SLUGS)("%s: every rule off adds no alert, banner or item to fix", (slug) => {
    const vm = buildSidebarViewModel({ ...sidebarInput(slug), rules: { settings: off } });
    expect(cardsOf(vm).every((c) => c.card === undefined || c.card.alerts === undefined)).toBe(
      true,
    );
    expect(vm.work.alertsBanner).toBeUndefined();
    expect(vm.toFix).toBeUndefined();
  });

  it("flags something in the recorded projects (the test below is not empty)", () => {
    const total = SLUGS.map(
      (slug) =>
        buildSidebarViewModel({ ...sidebarInput(slug), rules: { settings: on({}) } }).toFix
          ?.length ?? 0,
    );
    expect(total.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  });

  it.each(SLUGS)("%s: noTasksWhenStarted flags started requirement or bug items only", (slug) => {
    const input = { ...sidebarInput(slug), pullRequests: { mine: UNKNOWN, linked: UNKNOWN } };
    const vm = buildSidebarViewModel({ ...input, rules: { settings: on({}) } });
    const flagged = vm.toFix ?? [];
    const cards = cardsOf(vm).filter((c) => flagged.some((f) => f.id === c.id));
    expect(vm.work.alertsBanner?.shown ?? 0).toBe(flagged.length);
    for (const f of flagged) expect(f.alerts[0]?.message).toMatch(/has no tasks/);
    // Alerts only on items with no task row and that are started.
    for (const c of cards) expect(c.tasks ?? []).toEqual([]);
    const only = buildSidebarViewModel({ ...input, rules: { settings: on({}) }, onlyAlerts: true });
    const byId = (a: number, b: number) => a - b;
    expect(
      cardsOf(only)
        .map((c) => c.id)
        .sort(byId),
    ).toEqual(flagged.map((f) => f.id).sort(byId));
    expect(only.work.onlyAlerts).toBe(true);
  });

  it("snoozed alerts leave toFix, the banner and Show only these; the card keeps them (054)", () => {
    const input = {
      ...sidebarInput("agile"),
      pullRequests: { mine: UNKNOWN, linked: UNKNOWN },
      rules: { settings: on({}) },
      now: Date.UTC(2026, 10, 14, 10, 0),
    };
    const base = buildSidebarViewModel(input);
    const flagged = base.toFix ?? [];
    expect(flagged.length).toBeGreaterThan(0);
    const [first, ...rest] = flagged;
    const alert = first!.alerts[0]!;
    const snoozes = [
      {
        project: "My project",
        kind: "wi" as const,
        id: first!.id,
        rule: alert.rule,
        ...(alert.subject !== undefined ? { subject: alert.subject } : {}),
        end: input.now + 3_600_000,
      },
    ];
    const vm = buildSidebarViewModel({ ...input, snoozes });
    expect((vm.toFix ?? []).map((f) => f.id)).toEqual(rest.map((f) => f.id));
    expect(vm.work.alertsBanner?.shown ?? 0).toBe(rest.length);
    const card = cardsOf(vm).find((c) => c.id === first!.id)!;
    expect(card.card?.alerts).toBeUndefined();
    expect(card.card?.snoozed).toEqual([{ message: alert.message, until: expect.any(String) }]);
    // The host gets the snoozed alerts; the banner says "· 1 snoozed" while it shows (FR-005).
    expect(vm.snoozedAlerts).toEqual([
      {
        id: first!.id,
        title: first!.title,
        alerts: [alert],
        until: [{ message: alert.message, until: expect.stringMatching(/^until /) }],
      },
    ]);
    if (vm.work.alertsBanner) expect(vm.work.alertsBanner.snoozed).toBe(1);
    const only = buildSidebarViewModel({ ...input, snoozes, onlyAlerts: true });
    expect(cardsOf(only).map((c) => c.id)).not.toContain(first!.id);
    // An ended snooze is ignored.
    const ended = buildSidebarViewModel({
      ...input,
      snoozes: snoozes.map((s) => ({ ...s, end: input.now })),
    });
    expect(ended.toFix?.length).toBe(flagged.length);
  });
});
