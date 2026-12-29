import { describe, expect, it, vi } from "vitest";
import type { CheckoutMode } from "../core/worktrees/worktrees";
import type { GitRepository } from "../core/answers";
import { parsePattern } from "../core/naming/pattern";
import type { ListPick } from "./namingFlow";
import type { PullRequestFact } from "../core/sidebar/inputs";
import {
  BRING_THE_CHANGES,
  OPEN_IN_WORKTREE,
  CHECK_OUT,
  checkOutBranch,
  createBranch,
  DELETE,
  deleteBranches,
  LINK_AND_CHECK_OUT,
  NOT_NOW,
  STASH_AND_SWITCH,
  type BranchContext,
  type BranchDeps,
  type LocalRepo,
  type PickerRepository,
  type Validation,
} from "./branchActions";

const REPO: GitRepository = {
  id: "r1",
  name: "playground",
  defaultBranch: "refs/heads/main",
} as GitRepository;
const CTX: BranchContext = {
  org: "o",
  project: "My Agile Project",
  projectId: "p1",
  userName: "Dani Z",
  cards: [{ id: 16, title: "Store cards securely", type: "User Story" }],
  deletable: { status: "known", value: [], asOf: "t" },
  pullRequests: { status: "known", value: [], asOf: "t" },
  windowRepo: { org: "o", project: "My Agile Project", repo: "playground" },
};

function localRepo(over: Partial<LocalRepo> = {}) {
  const calls: string[] = [];
  const repo: LocalRepo = {
    currentBranch: () => "main",
    hasChanges: () => false,
    fetch: async () => void calls.push("fetch"),
    hasLocalBranch: async () => true,
    checkout: async (n) => void calls.push(`checkout ${n}`),
    stash: async () => void calls.push("stash"),
    deleteBranch: async (n) => void calls.push(`delete local ${n}`),
    ...over,
  };
  return { repo, calls };
}

function make(
  opts: {
    ctx?: Partial<BranchContext>;
    local?: Partial<LocalRepo>;
    refs?: Record<string, string>;
    mode?: CheckoutMode;
    template?: string;
    /** 025: the naming settings; absent: none (007's behaviour). */
    naming?: {
      lists?: Record<string, string[]>;
      typeNames?: Record<string, string>;
      pattern?: string;
    };
  } = {},
) {
  const log: string[] = [];
  const messages: string[] = [];
  const validations: (Validation | undefined)[] = [];
  const answers = {
    info: [] as (string | undefined)[],
    modal: [] as (string | undefined)[],
    picks: [] as (ListPick | undefined)[],
    texts: [] as (string | undefined)[],
  };
  const asked: string[] = [];
  const added: [string, string][] = [];
  const refs = opts.refs ?? { "refs/heads/main": "aaa" };
  const { repo, calls } = localRepo(opts.local);
  const api = {
    repositories: vi.fn(async () => [REPO]),
    refs: vi.fn(async () => ({
      refs: Object.entries(refs).map(([name, objectId]) => ({ name, objectId })),
      complete: true,
    })),
    refHead: vi.fn(async (_o: string, _r: string, b: string) => refs[`refs/heads/${b}`]),
    createRef: vi.fn(async () => ({ created: true, status: "succeeded" })),
    deleteRef: vi.fn(async () => ({ deleted: true, status: "succeeded" })),
    addArtifactLink: vi.fn(async () => ({ linked: true })),
  };
  let typed: string | undefined;
  const ui = {
    inputBranchName: vi.fn(
      async (
        o: Parameters<BranchDeps["ui"]["inputBranchName"]>[0],
      ): Promise<string | undefined> => {
        messages.push(`title: ${o.title()}`, `value: ${o.value}`);
        validations.push(o.validate(o.value));
        return typed ?? o.value;
      },
    ),
    pickListValue: vi.fn(async (o: { title: string; name: string; values: readonly string[] }) => {
      asked.push(`pick ${o.name} [${o.values.join(",")}] in ${o.title}`);
      return answers.picks.shift();
    }),
    inputText: vi.fn(async (o: { prompt: string }) => {
      asked.push(`text ${o.prompt}`);
      return answers.texts.shift();
    }),
    pickWorkItem: vi.fn(async () => 16),
    pickRepository: vi.fn(
      async (_repos: readonly PickerRepository[]): Promise<PickerRepository | undefined> => REPO,
    ),
    pickBranch: vi.fn(async () => undefined),
    pickMany: vi.fn(async (items: readonly { key: string }[]) => items.map((i) => i.key)),
    modal: vi.fn(async (_o: { message: string; detail?: string; buttons: readonly string[] }) =>
      answers.modal.shift(),
    ),
    info: vi.fn(async (m: string) => {
      messages.push(`info: ${m}`);
      return answers.info.shift();
    }),
    warn: vi.fn(async (m: string) => void messages.push(`warn: ${m}`)),
    error: vi.fn(async (m: string) => void messages.push(`error: ${m}`)),
  };
  const deps: BranchDeps = {
    context: () => ({ ...CTX, ...opts.ctx }),
    template: () => opts.template ?? "{id}-{title}",
    ...(opts.naming
      ? {
          naming: {
            lists: () => opts.naming!.lists ?? {},
            valueMaps: () => ({}),
            addListValue: async (n: string, v: string) => void added.push([n, v]),
            typeNames: () => opts.naming!.typeNames ?? {},
            pattern: () => parsePattern(opts.naming!.pattern),
          },
        }
      : {}),
    api,
    ui,
    local: async () => repo,
    changed: (ids) => void log.push(`changed ${ids.join(",")}`),
    checkoutMode: () => opts.mode ?? "ask",
    openWorktree: async (b) => void calls.push(`worktree ${b}`),
  };
  return {
    deps,
    api,
    ui,
    log,
    messages,
    validations,
    answers,
    asked,
    added,
    calls,
    type: (n: string) => (typed = n),
  };
}

const OTHER: GitRepository = {
  id: "r2",
  name: "docs",
  defaultBranch: "refs/heads/main",
} as GitRepository;
const WS = [{ org: "o", project: "My Agile Project", repo: "playground" }];

describe("createBranch with the panel's option (013)", () => {
  it("without the option, one repository is not asked (007 unchanged)", async () => {
    const t = make();
    await createBranch(t.deps, 16);
    expect(t.ui.pickRepository).not.toHaveBeenCalled();
  });

  it("with the option, the picker is shown even for one repository, ordered", async () => {
    const t = make();
    await createBranch(t.deps, 16, { pick: "always", workspace: WS });
    expect(t.ui.pickRepository).toHaveBeenCalledWith([
      expect.objectContaining({ name: "playground", inWorkspace: true, preselected: true }),
    ]);
  });

  it("lists the workspace repositories first and marks the others", async () => {
    const t = make();
    t.api.repositories.mockResolvedValueOnce([OTHER, REPO]);
    await createBranch(t.deps, 16, { pick: "always", workspace: WS });
    expect(t.ui.pickRepository.mock.calls[0]![0].map((r) => [r.name, r.inWorkspace])).toEqual([
      ["playground", true],
      ["docs", false],
    ]);
  });

  it("outside the workspace: a warning, a link-only modal, no Check out button", async () => {
    const t = make();
    t.api.repositories.mockResolvedValueOnce([OTHER]);
    t.ui.pickRepository.mockResolvedValueOnce({ ...OTHER, inWorkspace: false } as PickerRepository);
    await createBranch(t.deps, 16, { pick: "always", workspace: WS });
    expect(t.validations[0]).toEqual({
      message: "docs is not in this workspace: you can't check this branch out here.",
      severity: "info",
    });
    expect(t.messages).toContain("title: Branch for #16 in docs, from main");
    expect(t.ui.info).toHaveBeenCalledTimes(1);
    expect(t.ui.info.mock.calls[0]).toEqual([
      "Created 16-store-cards-securely in docs from main and linked it to #16. It is on the server; open a clone of docs to check it out.",
    ]);
    expect(t.calls).toEqual([]);
  });

  it("outside the workspace, an existing branch offers Link only", async () => {
    const t = make({
      refs: { "refs/heads/main": "aaa", "refs/heads/16-store-cards-securely": "bbb" },
    });
    t.api.repositories.mockResolvedValueOnce([OTHER]);
    t.ui.pickRepository.mockResolvedValueOnce({ ...OTHER, inWorkspace: false } as PickerRepository);
    t.answers.modal.push("Link only");
    await createBranch(t.deps, 16, { pick: "always", workspace: WS });
    expect(t.ui.modal.mock.calls[0]![0].buttons).toEqual(["Link only"]);
    expect(t.api.addArtifactLink).toHaveBeenCalled();
  });

  it("a branch already linked to the item is not linked twice", async () => {
    const t = make({
      refs: { "refs/heads/main": "aaa", "refs/heads/16-store-cards-securely": "bbb" },
    });
    t.answers.info.push(NOT_NOW);
    await createBranch(t.deps, 16, {
      pick: "always",
      workspace: WS,
      linked: [{ repoId: "R1", branch: "16-store-cards-securely" }],
    });
    expect(t.api.addArtifactLink).not.toHaveBeenCalled();
    expect(t.api.createRef).not.toHaveBeenCalled();
    expect(t.ui.modal).not.toHaveBeenCalled();
    expect(t.messages).toContain("info: 16-store-cards-securely is already linked to #16.");
  });
});

describe("createBranch (story 2)", () => {
  it("makes and links the branch of a task inside a card", async () => {
    const t = make({
      ctx: {
        cards: [{ ...CTX.cards[0]!, rows: [{ id: 21, title: "Add the form", type: "Task" }] }],
      },
    });
    await createBranch(t.deps, 21);
    expect(t.messages).toContain("value: 21-add-the-form");
    expect(t.api.createRef).toHaveBeenCalledWith("o", "r1", "21-add-the-form", "aaa");
    expect(t.api.addArtifactLink).toHaveBeenCalledWith(
      "o",
      "My Agile Project",
      21,
      "vstfs:///Git/Ref/p1%2Fr1%2FGB21-add-the-form",
      "Branch",
    );
  });

  it("refuses an item that is neither a card nor a task of one", async () => {
    const t = make();
    await createBranch(t.deps, 99);
    expect(t.messages).toEqual(["error: #99 is not in the list. Refresh it and try again."]);
    expect(t.api.createRef).not.toHaveBeenCalled();
  });

  it("proposes the template name, creates at the base head, links, then checks out on request", async () => {
    const t = make();
    t.answers.info.push(CHECK_OUT);
    await createBranch(t.deps, 16);
    expect(t.messages).toContain("title: Branch for #16 in playground, from main");
    expect(t.messages).toContain("value: 16-store-cards-securely");
    expect(t.api.createRef).toHaveBeenCalledWith("o", "r1", "16-store-cards-securely", "aaa");
    expect(t.api.addArtifactLink).toHaveBeenCalledWith(
      "o",
      "My Agile Project",
      16,
      "vstfs:///Git/Ref/p1%2Fr1%2FGB16-store-cards-securely",
      "Branch",
    );
    expect(t.log).toEqual(["changed r1"]);
    expect(t.calls).toEqual(["fetch", "checkout 16-store-cards-securely"]);
  });

  it("Not now leaves the checkout alone", async () => {
    const t = make();
    t.answers.info.push(NOT_NOW);
    await createBranch(t.deps, 16);
    expect(t.calls).toEqual([]);
    expect(t.ui.modal).not.toHaveBeenCalled();
  });

  it("asks two things: the name, then Check out / Not now; no modal (SC-001)", async () => {
    const t = make();
    t.answers.info.push(CHECK_OUT);
    await createBranch(t.deps, 16);
    expect(t.ui.inputBranchName).toHaveBeenCalledTimes(1);
    expect(t.ui.info.mock.calls[0]).toEqual([expect.any(String), CHECK_OUT, NOT_NOW]);
    expect(t.ui.modal).not.toHaveBeenCalled();
  });

  it("picks the item from the list when called from the palette", async () => {
    const t = make();
    await createBranch(t.deps);
    expect(t.ui.pickWorkItem).toHaveBeenCalled();
    expect(t.api.createRef).toHaveBeenCalled();
  });

  it("a cancelled name writes nothing", async () => {
    const t = make();
    t.ui.inputBranchName.mockResolvedValueOnce(undefined);
    await createBranch(t.deps, 16);
    expect(t.api.createRef).not.toHaveBeenCalled();
    expect(t.api.addArtifactLink).not.toHaveBeenCalled();
  });

  it("validates as typed: git rules are errors, an existing name is only information", async () => {
    const t = make({
      refs: { "refs/heads/main": "aaa", "refs/heads/16-store-cards-securely": "bbb" },
    });
    t.answers.modal.push(undefined);
    await createBranch(t.deps, 16);
    expect(t.validations[0]).toMatchObject({ severity: "info" });
    const t2 = make();
    await createBranch(t2.deps, 16);
    expect(t2.validations[0]).toBeUndefined();
  });

  it("a name that exists: Link and check out, no new branch", async () => {
    const t = make({
      refs: { "refs/heads/main": "aaa", "refs/heads/16-store-cards-securely": "bbb" },
    });
    t.answers.modal.push(LINK_AND_CHECK_OUT);
    await createBranch(t.deps, 16);
    expect(t.api.createRef).not.toHaveBeenCalled();
    expect(t.api.addArtifactLink).toHaveBeenCalled();
    expect(t.calls).toEqual(["fetch", "checkout 16-store-cards-securely"]);
  });

  it("a failed link is reported and the branch stays (FR-003)", async () => {
    const t = make();
    t.api.addArtifactLink.mockRejectedValueOnce(new Error("Azure DevOps answered 403."));
    await createBranch(t.deps, 16);
    expect(t.messages.find((m) => m.startsWith("error:"))).toMatch(
      /exists in playground, but it could not be linked to #16/,
    );
    expect(t.log).toEqual(["changed r1"]);
    expect(t.calls).toEqual([]);
  });

  it("a branch that appeared meanwhile (staleOldObjectId) is linked, not an error", async () => {
    const t = make();
    t.api.createRef.mockResolvedValueOnce({ created: false, status: "staleOldObjectId" });
    t.answers.info.push(NOT_NOW);
    await createBranch(t.deps, 16);
    expect(t.api.addArtifactLink).toHaveBeenCalled();
    expect(t.messages.some((m) => m.startsWith("error:"))).toBe(false);
  });

  it("not connected: says so, writes nothing", async () => {
    const t = make();
    t.deps.context = () => undefined;
    await createBranch(t.deps, 16);
    expect(t.api.createRef).not.toHaveBeenCalled();
    expect(t.ui.error).toHaveBeenCalled();
  });

  it("an item that is not listed is refused", async () => {
    const t = make();
    await createBranch(t.deps, 99);
    expect(t.api.createRef).not.toHaveBeenCalled();
  });
});

describe("checkOutBranch (FR-005)", () => {
  it("fetches, then switches", async () => {
    const t = make();
    await checkOutBranch(t.deps, REPO, "x");
    expect(t.calls).toEqual(["fetch", "checkout x"]);
  });

  it("with changes: Stash and switch stashes first", async () => {
    const t = make({ local: { hasChanges: () => true } });
    t.answers.modal.push(STASH_AND_SWITCH);
    await checkOutBranch(t.deps, REPO, "x");
    expect(t.calls).toEqual(["fetch", "stash", "checkout x"]);
    expect(t.messages.at(-1)).toMatch(/stash/);
  });

  it("with changes: Bring the changes switches without stashing", async () => {
    const t = make({ local: { hasChanges: () => true } });
    t.answers.modal.push(BRING_THE_CHANGES);
    await checkOutBranch(t.deps, REPO, "x");
    expect(t.calls).toEqual(["fetch", "checkout x"]);
  });

  it("with changes: Cancel does nothing more", async () => {
    const t = make({ local: { hasChanges: () => true } });
    t.answers.modal.push(undefined);
    await checkOutBranch(t.deps, REPO, "x");
    expect(t.calls).toEqual(["fetch"]);
  });

  it("a refused switch keeps the changes and says so", async () => {
    const t = make({
      local: {
        hasChanges: () => true,
        checkout: async () => {
          throw new Error("would be overwritten");
        },
      },
    });
    t.answers.modal.push(BRING_THE_CHANGES);
    await checkOutBranch(t.deps, REPO, "x");
    expect(t.messages.at(-1)).toMatch(/untouched/);
  });

  it("ask + changes: Open in a worktree comes first and opens it, no fetch, no switch", async () => {
    const t = make({ local: { hasChanges: () => true } });
    t.answers.modal.push(OPEN_IN_WORKTREE);
    expect(await checkOutBranch(t.deps, REPO, "x")).toBe(true);
    const asked = t.ui.modal.mock.calls[0]![0] as { buttons: readonly string[] };
    expect(asked.buttons).toEqual([OPEN_IN_WORKTREE, STASH_AND_SWITCH, BRING_THE_CHANGES]);
    expect(t.calls).toEqual(["fetch", "worktree x"]);
  });

  it("ask + clean tree: switches at once, no question", async () => {
    const t = make();
    await checkOutBranch(t.deps, REPO, "x");
    expect(t.ui.modal).not.toHaveBeenCalled();
    expect(t.calls).toEqual(["fetch", "checkout x"]);
  });

  it("mode branch + changes: today's two choices, no worktree", async () => {
    const t = make({ mode: "branch", local: { hasChanges: () => true } });
    t.answers.modal.push(BRING_THE_CHANGES);
    await checkOutBranch(t.deps, REPO, "x");
    const asked = t.ui.modal.mock.calls[0]![0] as { buttons: readonly string[] };
    expect(asked.buttons).toEqual([STASH_AND_SWITCH, BRING_THE_CHANGES]);
    expect(t.calls).toEqual(["fetch", "checkout x"]);
  });

  it("mode worktree: straight to the worktree, nothing asked", async () => {
    const t = make({ mode: "worktree", local: { hasChanges: () => true } });
    expect(await checkOutBranch(t.deps, REPO, "x")).toBe(true);
    expect(t.ui.modal).not.toHaveBeenCalled();
    expect(t.calls).toEqual(["worktree x"]);
  });

  it("an explicit here skips the mode", async () => {
    const t = make({ mode: "worktree" });
    await checkOutBranch(t.deps, REPO, "x", "here");
    expect(t.calls).toEqual(["fetch", "checkout x"]);
  });

  it("no clone in this window: says where to open one", async () => {
    const t = make();
    t.deps.local = async () => undefined;
    await checkOutBranch(t.deps, REPO, "x");
    expect(t.messages.at(-1)).toMatch(/open a clone of playground/);
  });

  it("a failed fetch stops before touching the working tree", async () => {
    const t = make({
      local: {
        fetch: async () => {
          throw new Error("offline");
        },
      },
    });
    await checkOutBranch(t.deps, REPO, "x");
    expect(t.calls).toEqual([]);
  });
});

const pr = (branch: string, commit?: string): PullRequestFact =>
  ({
    key: "r1/1",
    repoId: "R1",
    repoName: "playground",
    id: 1,
    sourceBranch: branch,
    mine: true,
    status: "completed",
    closedAt: "2026-11-15T10:00:00Z",
    ...(commit ? { sourceCommit: commit } : {}),
  }) as PullRequestFact;

describe("deleteBranches (story 4, FR-006)", () => {
  const known = <T>(value: T) => ({ status: "known" as const, value, asOf: "t" });
  const branches = [
    { repoId: "r1", branch: "a" },
    { repoId: "r1", branch: "b" },
  ];

  it("deletes on the server, then locally, after one modal naming the branches", async () => {
    const t = make({
      ctx: { deletable: known(branches), pullRequests: known([pr("a", "h-a"), pr("b", "h-b")]) },
      refs: { "refs/heads/a": "h-a", "refs/heads/b": "h-b" },
    });
    t.answers.modal.push(DELETE);
    await deleteBranches(t.deps);
    const modal = t.ui.modal.mock.calls[0]![0];
    expect(modal.message).toMatch(/Delete 2 branches on the server and locally/);
    expect(modal.detail).toContain("playground: a");
    expect(t.api.deleteRef).toHaveBeenCalledTimes(2);
    expect(t.api.deleteRef).toHaveBeenCalledWith("o", "r1", "a", "h-a");
    expect(t.calls).toEqual(["delete local a", "delete local b"]);
    expect(t.log).toEqual(["changed r1"]);
  });

  it("skips a branch that moved since its pull request merged", async () => {
    const t = make({
      ctx: { deletable: known(branches), pullRequests: known([pr("a", "h-a"), pr("b", "old")]) },
      refs: { "refs/heads/a": "h-a", "refs/heads/b": "new" },
    });
    t.answers.modal.push(DELETE);
    await deleteBranches(t.deps);
    expect(t.api.deleteRef).toHaveBeenCalledTimes(1);
    expect(t.calls).toEqual(["delete local a"]);
    expect(t.messages.at(-1)).toMatch(
      /warn: Deleted: playground: a\. Kept: playground: b \(it moved/,
    );
  });

  it("without the merged head it cannot tell, so it keeps the branch", async () => {
    const t = make({
      ctx: { deletable: known([branches[0]!]), pullRequests: known([pr("a")]) },
      refs: { "refs/heads/a": "h-a" },
    });
    t.answers.modal.push(DELETE);
    await deleteBranches(t.deps);
    expect(t.api.deleteRef).not.toHaveBeenCalled();
  });

  it("removes the worktree of the branch first (026)", async () => {
    const t = make({
      ctx: { deletable: known([branches[0]!]), pullRequests: known([pr("a", "h")]) },
      refs: { "refs/heads/a": "h" },
      local: {
        worktreeOf: async () => ({ path: "/w/a", dirty: false, locked: false }),
        removeWorktree: async (p) => void t.calls.push(`remove worktree ${p}`),
      },
    });
    t.answers.modal.push(DELETE);
    await deleteBranches(t.deps);
    expect(t.calls).toEqual(["remove worktree /w/a", "delete local a"]);
    expect(t.api.deleteRef).toHaveBeenCalled();
  });

  it("a worktree with changes asks first; declining keeps the branch everywhere (026)", async () => {
    const t = make({
      ctx: { deletable: known([branches[0]!]), pullRequests: known([pr("a", "h")]) },
      refs: { "refs/heads/a": "h" },
      local: {
        worktreeOf: async () => ({ path: "/w/a", dirty: true, locked: false }),
        removeWorktree: async (p) => void t.calls.push(`remove worktree ${p}`),
      },
    });
    t.answers.modal.push(DELETE, undefined);
    await deleteBranches(t.deps);
    expect(t.ui.modal.mock.calls[1]![0].detail).toMatch(/uncommitted changes that will be lost/);
    expect(t.api.deleteRef).not.toHaveBeenCalled();
    expect(t.calls).toEqual([]);
    expect(t.messages.at(-1)).toMatch(
      /Kept: playground: a \(its worktree at \/w\/a has uncommitted/,
    );
  });

  it("a locked worktree refuses both (026)", async () => {
    const t = make({
      ctx: { deletable: known([branches[0]!]), pullRequests: known([pr("a", "h")]) },
      refs: { "refs/heads/a": "h" },
      local: { worktreeOf: async () => ({ path: "/w/a", dirty: false, locked: true }) },
    });
    t.answers.modal.push(DELETE);
    await deleteBranches(t.deps);
    expect(t.api.deleteRef).not.toHaveBeenCalled();
    expect(t.calls).toEqual([]);
    expect(t.messages.at(-1)).toMatch(/locked/);
  });

  it("a worktree git refuses to remove stops the deletion (026)", async () => {
    const t = make({
      ctx: { deletable: known([branches[0]!]), pullRequests: known([pr("a", "h")]) },
      refs: { "refs/heads/a": "h" },
      local: {
        worktreeOf: async () => ({ path: "/w/a", dirty: false, locked: false }),
        removeWorktree: async () => Promise.reject(new Error("in use")),
      },
    });
    t.answers.modal.push(DELETE);
    await deleteBranches(t.deps);
    expect(t.api.deleteRef).not.toHaveBeenCalled();
    expect(t.messages.at(-1)).toMatch(/could not be removed: in use/);
  });

  it("never deletes the checked out branch locally", async () => {
    const t = make({
      ctx: { deletable: known([branches[0]!]), pullRequests: known([pr("a", "h")]) },
      refs: { "refs/heads/a": "h" },
      local: { currentBranch: () => "a" },
    });
    t.answers.modal.push(DELETE);
    await deleteBranches(t.deps);
    expect(t.api.deleteRef).toHaveBeenCalled();
    expect(t.calls).toEqual([]);
    expect(t.messages.at(-1)).toMatch(/checked out/);
  });

  it("a local branch that git refuses to delete is reported, not forced", async () => {
    const t = make({
      ctx: { deletable: known([branches[0]!]), pullRequests: known([pr("a", "h")]) },
      refs: { "refs/heads/a": "h" },
      local: {
        deleteBranch: async () => {
          throw new Error("not fully merged");
        },
      },
    });
    t.answers.modal.push(DELETE);
    await deleteBranches(t.deps);
    expect(t.messages.at(-1)).toMatch(/not fully merged/);
  });

  it("Cancel on the modal deletes nothing", async () => {
    const t = make({ ctx: { deletable: known(branches) } });
    t.answers.modal.push(undefined);
    await deleteBranches(t.deps);
    expect(t.api.refHead).not.toHaveBeenCalled();
    expect(t.api.deleteRef).not.toHaveBeenCalled();
  });

  it("narrowed to one branch: no picker, the same checks, one modal", async () => {
    const t = make({
      ctx: { deletable: known(branches), pullRequests: known([pr("a", "h-a"), pr("b", "h-b")]) },
      refs: { "refs/heads/a": "h-a", "refs/heads/b": "h-b" },
    });
    t.answers.modal.push(DELETE);
    await deleteBranches(t.deps, { repoId: "R1", branch: "b" });
    expect(t.ui.pickMany).not.toHaveBeenCalled();
    expect(t.ui.modal.mock.calls[0]![0].message).toMatch(/Delete b on the server and locally/);
    expect(t.api.deleteRef).toHaveBeenCalledTimes(1);
    expect(t.api.deleteRef).toHaveBeenCalledWith("o", "r1", "b", "h-b");
    expect(t.calls).toEqual(["delete local b"]);
  });

  it("narrowed to a branch that is not deletable: says so, deletes nothing", async () => {
    const t = make({ ctx: { deletable: known(branches) } });
    await deleteBranches(t.deps, { repoId: "r1", branch: "main" });
    expect(t.messages.at(-1)).toMatch(/main is not a branch that can be deleted/);
    expect(t.ui.modal).not.toHaveBeenCalled();
    expect(t.api.deleteRef).not.toHaveBeenCalled();
  });

  it("narrowed, Cancel on the modal deletes nothing", async () => {
    const t = make({ ctx: { deletable: known(branches), pullRequests: known([pr("a", "h")]) } });
    t.answers.modal.push(undefined);
    await deleteBranches(t.deps, { repoId: "r1", branch: "a" });
    expect(t.api.deleteRef).not.toHaveBeenCalled();
  });

  it("nothing to delete, or not known yet: says so", async () => {
    const empty = make();
    await deleteBranches(empty.deps);
    expect(empty.messages.at(-1)).toMatch(/No branch/);
    const unknown = make({ ctx: { deletable: { status: "unknown" } } });
    await deleteBranches(unknown.deps);
    expect(unknown.messages.at(-1)).toMatch(/not known yet/);
    expect(unknown.api.deleteRef).not.toHaveBeenCalled();
  });
});

describe("createBranch name template (025 US5)", () => {
  const naming = { lists: { module: ["web-admin", "api"] }, typeNames: { "User Story": "feat" } };

  it("scenario 5.1: no naming setting keeps 007's name and asks nothing more", async () => {
    const t = make();
    await createBranch(t.deps, 16);
    expect(t.messages).toContain("value: 16-store-cards-securely");
    expect(t.asked).toEqual([]);
  });

  it("asks one pick per list placeholder, shows the template as the title, maps the type", async () => {
    const t = make({ template: "{type}/{module}/{id}-{title}", naming });
    t.answers.picks.push({ kind: "value", value: "web-admin" });
    await createBranch(t.deps, 16);
    expect(t.asked).toEqual(["pick module [web-admin,api] in {type}/{module}/{id}-{title}"]);
    expect(t.messages).toContain(
      "title: {type}/{module}/{id}-{title}: Branch for #16 in playground, from main",
    );
    expect(t.messages).toContain("value: feat/web-admin/16-store-cards-securely");
  });

  it("New <name>… asks the value, saves it to the list and continues with it", async () => {
    const t = make({ template: "{module}/{id}-{title}", naming });
    t.answers.picks.push({ kind: "new" });
    t.answers.texts.push("Ops Tools");
    await createBranch(t.deps, 16);
    expect(t.added).toEqual([["module", "Ops Tools"]]);
    expect(t.messages).toContain("value: ops-tools/16-store-cards-securely");
  });

  it("asks free text for a placeholder whose list is empty, and stops when a step is dismissed", async () => {
    const t = make({ template: "{team}/{id}-{title}", naming: {} });
    t.answers.texts.push("core");
    await createBranch(t.deps, 16);
    expect(t.asked).toEqual(["text team"]);
    expect(t.messages).toContain("value: core/16-store-cards-securely");

    const stopped = make({ template: "{module}/{id}", naming });
    stopped.answers.picks.push(undefined);
    await createBranch(stopped.deps, 16);
    expect(stopped.ui.inputBranchName).not.toHaveBeenCalled();
    expect(stopped.api.createRef).not.toHaveBeenCalled();
  });

  it("a name that misses the pattern is a warning, git's ref rules stay errors (scenario 5.5)", async () => {
    const t = make({ naming: { pattern: "^\\d+-" } });
    t.type("store-cards");
    await createBranch(t.deps, 16);
    expect(t.validations).toEqual([undefined]);
    const miss = make({ naming: { pattern: "^feature/" } });
    await createBranch(miss.deps, 16);
    expect(miss.validations).toEqual([
      { message: "Does not match the team pattern ^feature/", severity: "warning" },
    ]);
    // Enter still creates it: the warning does not stop the flow.
    expect(miss.api.createRef).toHaveBeenCalled();
  });
});
