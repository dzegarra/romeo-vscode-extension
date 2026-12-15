import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { FIXTURES_DIR, loadFixture } from "../../test/fixtures";
import { AzdoError } from "../azdo/errors";
import type { GitRepository, PolicyEvaluation, PullRequestAnswer } from "../core/answers";
import type { TimelineRecord } from "../core/pullRequests/ciLog";
import { BUILD_POLICY } from "../core/pullRequests/status";
import { parsePattern } from "../core/naming/pattern";
import type { ListPick } from "./namingFlow";
import { pullRequest } from "../core/sidebar/testing/facts";
import {
  CANCEL_AUTO_COMPLETE,
  OPEN_IN_BROWSER,
  OPEN_RUN,
  PUBLISH,
  PUSH,
  cancelAutoComplete,
  completePullRequest,
  createPullRequest,
  createPullRequestFor,
  parseKey,
  restartPullRequestMerge,
  retargetPullRequest,
  RESTART_MERGE,
  RETARGET,
  type PrWriteEvent,
  publishPullRequest,
  showCiFailure,
  type PullRequestContext,
  type PullRequestDeps,
  type StepResult,
  type StepSpec,
} from "./pullRequestActions";

const REPO: GitRepository = {
  id: "r1",
  name: "playground",
  defaultBranch: "refs/heads/main",
} as GitRepository;
const CTX: PullRequestContext = {
  org: "o",
  project: "My Agile Project",
  projectId: "p1",
  meId: "me",
  cards: [
    {
      id: 12,
      title: "Pay with a saved card",
      branchRefs: [],
      rows: [
        { id: 30, title: "t", type: "x", state: "x", category: "InProgress", mine: true, depth: 1 },
        { id: 31, title: "t", type: "x", state: "x", category: "Completed", mine: true, depth: 1 },
      ],
    },
  ],
  mine: { status: "known", value: [], asOf: "t" },
  windowRepo: { org: "o", project: "My Agile Project", repo: "playground" },
  currentBranch: "12-pay",
};
const PR = {
  pullRequestId: 4,
  repository: { id: "r1", name: "playground" },
  status: "active",
  isDraft: false,
  title: "Pay",
  createdBy: { id: "me", displayName: "Me" },
  creationDate: "2026-11-16",
  sourceRefName: "refs/heads/12-pay",
  targetRefName: "refs/heads/main",
  mergeStatus: "succeeded",
  lastMergeSourceCommit: { commitId: "abcdef0123456789" },
} as PullRequestAnswer;

function make(
  opts: {
    ctx?: Partial<PullRequestContext>;
    pr?: Partial<PullRequestAnswer>;
    draft?: boolean;
    policies?: unknown[];
    items?: number[];
    heads?: Record<string, string>;
    /** 025: commit comments of the branch, newest first; the naming settings (absent: none). */
    commits?: string[] | Error;
    describeCommits?: boolean;
    naming?: {
      titleTemplate: string;
      branchTemplate?: string;
      lists?: Record<string, string[]>;
      valueMaps?: Record<string, { from: string; values: Record<string, string> }>;
      pattern?: string;
    };
  } = {},
) {
  const messages: string[] = [];
  const log: string[] = [];
  const added: [string, string][] = [];
  const asked: string[] = [];
  const preselected: (string | undefined)[] = [];
  const answers = {
    picks: [] as (ListPick | undefined)[],
    texts: [] as (string | undefined)[],
    modal: [] as (string | undefined)[],
    info: [] as (string | undefined)[],
    pick: [] as (string | undefined)[],
    title: [] as (string | undefined)[],
    steps: [] as StepResult[],
  };
  const specs: StepSpec[] = [];
  const events: PrWriteEvent[] = [];
  const heads = opts.heads ?? { "refs/heads/main": "aaa", "refs/heads/12-pay": "bbb" };
  const pr = { ...PR, ...opts.pr } as PullRequestAnswer;
  const api = {
    repositories: vi.fn(async () => [REPO]),
    refs: vi.fn(async () => ({
      refs: Object.keys(heads).map((name) => ({ name, objectId: "x" })),
      complete: true,
    })),
    refHead: vi.fn(async (_o: string, _r: string, b: string) => heads[`refs/heads/${b}`]),
    policies: vi.fn(async () => (opts.policies ?? []) as never),
    pullRequest: vi.fn(async () => pr),
    workItemIds: vi.fn(async () => opts.items ?? [12]),
    evaluations: vi.fn(async () => [] as PolicyEvaluation[]),
    commitComments: vi.fn(async (_o: string, _r: string, _t: string, _s: string) => {
      if (opts.commits instanceof Error) throw opts.commits;
      return opts.commits ?? [];
    }),
    create: vi.fn(async (_o: string, _r: string, _body: Record<string, unknown>) => ({
      ...PR,
      pullRequestId: 9,
    })),
    publish: vi.fn(async () => pr),
    complete: vi.fn(
      async (
        _o: string,
        _r: string,
        _id: number,
        _seen: string,
        _options: Record<string, unknown>,
      ) =>
        ({ stale: false, pr: { ...pr, status: "completed" } }) as
          | { stale: false; pr: PullRequestAnswer }
          | { stale: true },
    ),
    setAutoComplete: vi.fn(async () => pr),
    cancelAutoComplete: vi.fn(async () => pr),
    restartMerge: vi.fn(async () => pr),
    retarget: vi.fn(async (_o: string, _r: string, _id: number, _t: string) => pr),
    timeline: vi.fn(async () => [] as TimelineRecord[]),
    logLineCount: vi.fn(async () => undefined as number | undefined),
    logLines: vi.fn(async () => ""),
  };
  const ui = {
    pickListValue: vi.fn(
      async (o: {
        title: string;
        name: string;
        values: readonly string[];
        preselected?: string;
      }) => {
        asked.push(`pick ${o.name} [${o.values.join(",")}] in ${o.title}`);
        preselected.push(o.preselected);
        return answers.picks.shift();
      },
    ),
    inputText: vi.fn(async (o: { prompt: string }) => {
      asked.push(`text ${o.prompt}`);
      return answers.texts.shift();
    }),
    inputTitle: vi.fn(
      async (o: { value: string; title: string; warn?: (t: string) => string | undefined }) => {
        messages.push(`box: ${o.title}`);
        if (o.warn) messages.push(`warn: ${o.warn(o.value) ?? "none"}`);
        return answers.title.length ? answers.title.shift() : o.value;
      },
    ),
    pick: vi.fn(
      async (o: {
        items: readonly { key: string; label: string; description?: string; detail?: string }[];
        title: string;
      }) => {
        messages.push(`pick: ${o.title}`);
        return (answers.pick.length ? answers.pick.shift() : o.items[0]?.key) as never;
      },
    ),
    steps: () => ({
      show: vi.fn(async (spec: StepSpec) => {
        specs.push(spec);
        return answers.steps.shift() ?? { kind: "cancel" as const };
      }),
      close: () => void log.push("close steps"),
    }),
    modal: vi.fn(async (o: { message: string; detail?: string }) => {
      messages.push(`modal: ${o.message} | ${o.detail ?? ""}`);
      return answers.modal.shift();
    }),
    info: vi.fn(async (m: string) => {
      messages.push(`info: ${m}`);
      return answers.info.shift();
    }),
    warn: vi.fn(async (m: string) => void messages.push(`warn: ${m}`)),
    error: vi.fn(async (m: string) => void messages.push(`error: ${m}`)),
    showLog: vi.fn(
      async (name: string, content: string) => void log.push(`log ${name}\n${content}`),
    ),
    openExternal: vi.fn(async (u: string) => void log.push(`open ${u}`)),
  };
  const push = vi.fn(async (b: string) => void log.push(`push ${b}`));
  const deps: PullRequestDeps = {
    context: () => ({ ...CTX, ...opts.ctx }),
    createAsDraft: () => opts.draft ?? true,
    describeCommits: () => opts.describeCommits ?? false,
    ...(opts.naming
      ? {
          naming: {
            titleTemplate: () => opts.naming!.titleTemplate,
            branchTemplate: () => opts.naming!.branchTemplate ?? "{id}-{title}",
            lists: () => opts.naming!.lists ?? {},
            valueMaps: () => opts.naming!.valueMaps ?? {},
            addListValue: async (n: string, v: string) => void added.push([n, v]),
            pattern: () => parsePattern(opts.naming!.pattern),
          },
        }
      : {}),
    api,
    ui,
    local: async () => ({ push }),
    changed: (ids) => void log.push(`changed ${ids.join(",")}`),
    outcome: (e) => void events.push(e),
    pullRequestUrl: (_c, repo, id) => `https://x/${repo}/pullrequest/${id}`,
    buildUrl: (_c, id) => `https://x/build/${id}`,
    sleep: async () => undefined,
  };
  return { deps, api, ui, log, messages, answers, specs, push, events, added, asked, preselected };
}

describe("parseKey", () => {
  it("reads <repoId>/<id> only", () => {
    expect(parseKey("r1/4")).toEqual({ repoId: "r1", id: 4 });
    for (const bad of ["r1", "r1/0", "../x/2", "r1/4/5", ""]) expect(parseKey(bad)).toBeUndefined();
  });
});

describe("createPullRequest name template and description (025 US5)", () => {
  const branch = "bugfix/web-admin/12-pay-with-a-saved-card";
  const linked = {
    ctx: {
      currentBranch: branch,
      cards: [{ ...CTX.cards[0]!, branchRefs: [{ repoId: "r1", branch }] }],
    },
    heads: { "refs/heads/main": "aaa", [`refs/heads/${branch}`]: "bbb" },
  };
  const naming = {
    titleTemplate: "[{ids}] {feature}: {text}",
    branchTemplate: "{type}/{module}/{id}-{title}",
    lists: { feature: ["Web Administration", "Billing"] },
    valueMaps: { feature: { from: "module", values: { "web-admin": "Web Administration" } } },
  };

  it("scenario 5.1: no naming setting keeps the item's title and asks nothing more", async () => {
    const t = make({ ...linked });
    await createPullRequest(t.deps);
    expect(t.api.create.mock.calls[0]![2].title).toBe("Pay with a saved card");
    expect(t.asked).toEqual([]);
    expect(t.api.create.mock.calls[0]![2]).not.toHaveProperty("description");
  });

  it("asks the feature (preselected from the branch), shows the template as the title, fills {ids}", async () => {
    const t = make({ ...linked, naming });
    t.answers.picks.push({ kind: "value", value: "Web Administration" });
    t.answers.title.push("[12] Web Administration: Pay with a card");
    await createPullRequest(t.deps);
    expect(t.asked).toEqual([
      "pick feature [Web Administration,Billing] in [{ids}] {feature}: {text}",
    ]);
    expect(t.preselected).toEqual(["Web Administration"]);
    expect(t.ui.inputTitle.mock.calls[0]![0].value).toBe("[12] Web Administration:");
    expect(t.messages).toContain(
      `box: [{ids}] {feature}: {text}: Pull request from ${branch} into main`,
    );
    expect(t.api.create.mock.calls[0]![2].title).toBe("[12] Web Administration: Pay with a card");
  });

  it("scenario 5.4: a branch that does not fit its template preselects nothing", async () => {
    const t = make({ ...linked, naming: { ...naming, branchTemplate: "{type}/{id}" } });
    t.answers.picks.push({ kind: "value", value: "Billing" });
    await createPullRequest(t.deps);
    expect(t.preselected).toEqual([undefined]);
    expect(t.ui.inputTitle.mock.calls[0]![0].value).toBe("[12] Billing:");
  });

  it("New <name>… saves the value to the list and uses it; a dismissed step creates nothing", async () => {
    const t = make({ ...linked, naming });
    t.answers.picks.push({ kind: "new" });
    t.answers.texts.push("Ops");
    await createPullRequest(t.deps);
    expect(t.added).toEqual([["feature", "Ops"]]);
    expect(t.ui.inputTitle.mock.calls[0]![0].value).toBe("[12] Ops:");
    const u = make({ ...linked, naming });
    u.answers.picks.push(undefined);
    await createPullRequest(u.deps);
    expect(u.api.create).not.toHaveBeenCalled();
  });

  it("a title that misses the pattern is a warning in the box (scenario 5.5)", async () => {
    const t = make({ ...linked, naming: { titleTemplate: "", pattern: "^\\[\\d+\\]" } });
    await createPullRequest(t.deps);
    expect(t.messages).toContain("warn: Does not match the team pattern ^\\[\\d+\\]");
    expect(t.api.create).toHaveBeenCalled();
  });

  it("puts the commit subjects, oldest first, in the description of the created PR", async () => {
    const t = make({ ...linked, describeCommits: true, commits: ["Second\n\nbody", "First"] });
    await createPullRequest(t.deps);
    expect(t.api.commitComments).toHaveBeenCalledWith("o", "r1", "main", branch);
    expect(t.api.create.mock.calls[0]![2].description).toBe("- First\n- Second");
  });

  it("reads no commits and leaves the description empty with describeCommits off (default)", async () => {
    const t = make({ ...linked, commits: ["First"] });
    await createPullRequest(t.deps);
    expect(t.api.commitComments).not.toHaveBeenCalled();
    expect(t.api.create.mock.calls[0]![2]).not.toHaveProperty("description");
  });

  it("makes the PR without a description when the commits cannot be read", async () => {
    const t = make({ ...linked, describeCommits: true, commits: new Error("boom") });
    await createPullRequest(t.deps);
    expect(t.api.create).toHaveBeenCalled();
    expect(t.api.create.mock.calls[0]![2]).not.toHaveProperty("description");
  });
});

describe("createPullRequest (008 story 2, FR-004)", () => {
  it("creates a draft with the title of the linked card, after a confirmation naming the effects", async () => {
    const t = make({
      ctx: { cards: [{ ...CTX.cards[0]!, branchRefs: [{ repoId: "r1", branch: "12-pay" }] }] },
    });
    await createPullRequest(t.deps);
    expect(t.ui.inputTitle.mock.calls[0]![0].value).toBe("Pay with a saved card");
    const confirm = t.ui.pick.mock.calls[0]![0];
    expect(confirm.items.map((i) => i.label)).toEqual([
      "Create as draft",
      "Create and publish",
      "Change target…",
    ]);
    expect(confirm.items[0]!.detail).toContain("12-pay into main");
    expect(confirm.items[0]!.detail).toContain("Links #12.");
    expect(t.api.create).toHaveBeenCalledWith("o", "r1", {
      sourceRefName: "refs/heads/12-pay",
      targetRefName: "refs/heads/main",
      title: "Pay with a saved card",
      isDraft: true,
      workItemRefs: [{ id: "12" }],
    });
    expect(t.log).toContain("changed r1");
  });
  it("puts Create and publish first when the setting says so", async () => {
    const t = make({ draft: false });
    await createPullRequest(t.deps);
    expect(t.ui.pick.mock.calls[0]![0].items[0]!.label).toBe("Create and publish");
    expect(t.api.create.mock.calls[0]![2].isDraft).toBe(false);
  });
  it("uses the title the user typed and falls back to the branch name with no item", async () => {
    const t = make();
    t.answers.title.push("  My title ");
    await createPullRequest(t.deps);
    expect(t.api.create.mock.calls[0]![2].title).toBe("My title");
    const u = make({ ctx: { cards: [] } });
    await createPullRequest(u.deps);
    expect(u.ui.inputTitle.mock.calls[0]![0].value).toBe("12-pay");
  });
  it("offers to push a branch the server does not have, and writes nothing without a yes", async () => {
    const t = make({ heads: { "refs/heads/main": "aaa" } });
    await createPullRequest(t.deps);
    expect(t.messages.some((m) => m.startsWith("modal: 12-pay is not on the server"))).toBe(true);
    expect(t.push).not.toHaveBeenCalled();
    expect(t.api.create).not.toHaveBeenCalled();
    const u = make({ heads: { "refs/heads/main": "aaa" } });
    u.answers.modal.push(PUSH);
    await createPullRequest(u.deps);
    expect(u.push).toHaveBeenCalledWith("12-pay");
    expect(u.api.create).toHaveBeenCalled();
  });
  it("does not create when the push fails", async () => {
    const t = make({ heads: { "refs/heads/main": "aaa" } });
    t.answers.modal.push(PUSH);
    t.push.mockRejectedValueOnce(new Error("rejected"));
    await createPullRequest(t.deps);
    expect(t.api.create).not.toHaveBeenCalled();
    expect(t.messages).toContain(
      "error: 12-pay could not be pushed, so no pull request was made: rejected",
    );
  });
  it("changes the target from the repository's branches", async () => {
    const t = make({
      heads: { "refs/heads/main": "a", "refs/heads/12-pay": "b", "refs/heads/dev": "c" },
    });
    t.answers.pick.push("target", "dev", "publish");
    await createPullRequest(t.deps);
    expect(t.api.create.mock.calls[0]![2]).toMatchObject({
      targetRefName: "refs/heads/dev",
      isDraft: false,
    });
  });
  it("says so when the branch already has an open pull request of mine", async () => {
    const t = make({
      ctx: {
        mine: {
          status: "known",
          value: [pullRequest({ id: 3, repoId: "r1", sourceBranch: "12-pay" })],
          asOf: "t",
        },
      },
    });
    t.answers.info.push(OPEN_IN_BROWSER);
    await createPullRequest(t.deps);
    expect(t.api.create).not.toHaveBeenCalled();
    expect(t.log).toContain("open https://x/playground/pullrequest/3");
  });
  it("refuses the default branch, no checked-out branch and no clone", async () => {
    for (const [over, text] of [
      [{ currentBranch: "main" }, "default branch"],
      [{ currentBranch: undefined }, "Check out"],
      [{ windowRepo: undefined }, "No clone"],
    ] as const) {
      const t = make({ ctx: over });
      await createPullRequest(t.deps);
      expect(t.messages.join("\n")).toContain(text);
      expect(t.api.create).not.toHaveBeenCalled();
    }
  });
  it("shows the server's refusal and keeps nothing", async () => {
    const t = make();
    t.api.create.mockRejectedValueOnce(
      new AzdoError("http", "An active pull request exists.", 409),
    );
    await createPullRequest(t.deps);
    expect(t.messages).toContain(
      "error: The pull request was not created: An active pull request exists.",
    );
    expect(t.log.some((l) => l.startsWith("changed"))).toBe(false);
  });
});

describe("createPullRequestFor (013 FR-008, a branch row)", () => {
  const row = { repoId: "r1", branch: "12-pay" };
  // No window repository, no checked-out branch, no clone: the row needs none of them.
  const away = { windowRepo: undefined, currentBranch: undefined } as const;
  const noLocal = (t: ReturnType<typeof make>) => {
    const local = vi.fn(async () => undefined);
    t.deps.local = local;
    return local;
  };

  it("creates the PR on the server: no local repository, no push", async () => {
    const t = make({
      ctx: {
        ...away,
        cards: [{ ...CTX.cards[0]!, branchRefs: [{ repoId: "r1", branch: "12-pay" }] }],
      },
    });
    const local = noLocal(t);
    await createPullRequestFor(t.deps, row);
    expect(t.api.create).toHaveBeenCalledWith("o", "r1", {
      sourceRefName: "refs/heads/12-pay",
      targetRefName: "refs/heads/main",
      title: "Pay with a saved card",
      isDraft: true,
      workItemRefs: [{ id: "12" }],
    });
    expect(local).not.toHaveBeenCalled();
    expect(t.push).not.toHaveBeenCalled();
    expect(t.api.refHead).not.toHaveBeenCalled();
    expect(t.log).toContain("changed r1");
  });
  it("shares the title, publish and target choices", async () => {
    const t = make({ ctx: away, heads: { "refs/heads/main": "a", "refs/heads/dev": "c" } });
    t.answers.title.push(" Mine ");
    t.answers.pick.push("target", "dev", "publish");
    await createPullRequestFor(t.deps, row);
    expect(t.api.create.mock.calls[0]![2]).toMatchObject({
      title: "Mine",
      targetRefName: "refs/heads/dev",
      isDraft: false,
    });
  });
  it("says so when the branch already has an open pull request of mine", async () => {
    const t = make({
      ctx: {
        ...away,
        mine: {
          status: "known",
          value: [pullRequest({ id: 3, repoId: "r1", sourceBranch: "12-pay" })],
          asOf: "t",
        },
      },
    });
    t.answers.info.push(OPEN_IN_BROWSER);
    await createPullRequestFor(t.deps, row);
    expect(t.api.create).not.toHaveBeenCalled();
    expect(t.log).toContain("open https://x/playground/pullrequest/3");
  });
  it("refuses the default branch", async () => {
    const t = make({ ctx: away });
    await createPullRequestFor(t.deps, { repoId: "r1", branch: "main" });
    expect(t.messages.join("\n")).toContain("default branch");
    expect(t.api.create).not.toHaveBeenCalled();
  });
  it("gives an error for an unknown repository id", async () => {
    const t = make({ ctx: away });
    await createPullRequestFor(t.deps, { repoId: "nope", branch: "12-pay" });
    expect(t.messages).toContain("error: The repository was not found in this project.");
    expect(t.api.create).not.toHaveBeenCalled();
  });
  it("writes nothing when cancelled at the title or at the choice", async () => {
    const t = make({ ctx: away });
    t.answers.title.push(undefined);
    await createPullRequestFor(t.deps, row);
    const u = make({ ctx: away });
    u.answers.pick.push(undefined);
    await createPullRequestFor(u.deps, row);
    for (const x of [t, u]) {
      expect(x.api.create).not.toHaveBeenCalled();
      expect(x.log.some((l) => l.startsWith("changed"))).toBe(false);
    }
  });
  it("writes nothing when cancelled while changing the target", async () => {
    const t = make({ ctx: away });
    t.answers.pick.push("target", undefined, undefined);
    await createPullRequestFor(t.deps, row);
    expect(t.api.create).not.toHaveBeenCalled();
  });
});

describe("publishPullRequest", () => {
  it("asks, naming the effect, then publishes", async () => {
    const t = make({ pr: { isDraft: true } });
    t.answers.modal.push(PUBLISH);
    await publishPullRequest(t.deps, "r1/4");
    expect(t.messages.find((m) => m.startsWith("modal"))).toContain("Reviewers are asked");
    expect(t.api.publish).toHaveBeenCalledWith("o", "r1", 4);
    expect(t.log).toContain("changed r1");
  });
  it("writes nothing when the modal is dismissed, nor for a published or closed one", async () => {
    const t = make({ pr: { isDraft: true } });
    await publishPullRequest(t.deps, "r1/4");
    expect(t.api.publish).not.toHaveBeenCalled();
    const u = make();
    await publishPullRequest(u.deps, "r1/4");
    expect(u.messages).toContain("info: !4 is already published.");
    const v = make({ pr: { status: "completed" } });
    await publishPullRequest(v.deps, "r1/4");
    expect(v.api.publish).not.toHaveBeenCalled();
  });
});

const next = (...keys: string[]): StepResult => ({ kind: "next", keys });

describe("completePullRequest: the quick pick of three steps (008 FR-004)", () => {
  it("completes with the strategy, options and the commit the user saw", async () => {
    const t = make();
    t.answers.steps.push(next("squash"), next("delete", "items"), next("confirm"));
    await completePullRequest(t.deps, "r1/4", false);
    expect(t.specs.map((s) => [s.step, s.canPickMany, s.back])).toEqual([
      [1, false, false],
      [2, true, true],
      [3, false, true],
    ]);
    expect(t.api.complete).toHaveBeenCalledWith("o", "r1", 4, "abcdef0123456789", {
      mergeStrategy: "squash",
      deleteSourceBranch: true,
      transitionWorkItems: true,
    });
    const confirm = t.specs[2]!.items([])[0]!;
    expect(confirm.label).toBe("Squash merge !4 into main, delete 12-pay, close #12");
    expect(t.log).toContain("close steps");
    expect(t.messages).toContain("info: !4 is completed.");
  });
  it("completes at the commit the caller saw instead of the live one", async () => {
    const t = make();
    t.answers.steps.push(next("squash"), next(), next("confirm"));
    await completePullRequest(t.deps, "r1/4", false, "seen123");
    expect(t.api.complete.mock.calls[0]![3]).toBe("seen123");
  });
  it("offers only the strategies the policy allows, and skips the step when there is one", async () => {
    const policies = [
      {
        id: 13,
        isEnabled: true,
        type: { id: "fa4e907d-c16b-4a4c-9dfa-4916e5d171ab" },
        settings: {
          allowSquash: true,
          scope: [{ refName: "refs/heads/main", matchKind: "Exact", repositoryId: "r1" }],
        },
      },
    ];
    const t = make({ policies });
    t.answers.steps.push(next("delete"), next("confirm"));
    await completePullRequest(t.deps, "r1/4", false);
    expect(t.specs.map((s) => s.step)).toEqual([2, 3]);
    expect(t.specs[0]!.back).toBe(false);
    expect(t.api.complete.mock.calls[0]![4]).toMatchObject({ mergeStrategy: "squash" });
    const two = make({
      policies: [{ ...policies[0]!, settings: { ...policies[0]!.settings, allowRebase: true } }],
    });
    two.answers.steps.push(next("rebase"), next(), next("confirm"));
    await completePullRequest(two.deps, "r1/4", false);
    expect(two.specs[0]!.items([]).map((i) => i.key)).toEqual(["squash", "rebase"]);
    expect(two.api.complete.mock.calls[0]![4]).toMatchObject({
      mergeStrategy: "rebase",
      deleteSourceBranch: false,
    });
  });
  it("warns about open children only while the linked items option is picked", async () => {
    const t = make();
    t.answers.steps.push(next("squash"), { kind: "cancel" });
    await completePullRequest(t.deps, "r1/4", false);
    const items = t.specs[1]!.items;
    expect(items([]).map((i) => i.key)).toEqual(["delete", "items"]);
    const withWarning = items(["items"]);
    expect(withWarning.map((i) => i.label)).toContain(
      "$(warning) #12 has 1 open task; Azure DevOps will close it anyway",
    );
    expect(withWarning.filter((i) => i.pickable === false)).toHaveLength(1);
  });
  it("the back button returns to the step before and keeps what was chosen", async () => {
    const t = make();
    t.answers.steps.push(
      next("rebase"),
      next("delete"),
      { kind: "back" },
      next("delete", "items"),
      next("confirm"),
    );
    await completePullRequest(t.deps, "r1/4", false);
    expect(t.specs.map((s) => s.step)).toEqual([1, 2, 3, 2, 3]);
    expect(t.specs[3]!.picked).toEqual(["delete"]);
    expect(t.api.complete.mock.calls[0]![4]).toMatchObject({
      mergeStrategy: "rebase",
      transitionWorkItems: true,
    });
  });
  it("Escape at any step writes nothing", async () => {
    const t = make();
    t.answers.steps.push(next("squash"), next("delete"), { kind: "cancel" });
    await completePullRequest(t.deps, "r1/4", false);
    expect(t.api.complete).not.toHaveBeenCalled();
    expect(t.log).toContain("close steps");
  });
  it("a push after the user looked: nothing is completed, and it is said", async () => {
    const t = make();
    t.answers.steps.push(next("squash"), next(), next("confirm"));
    t.api.complete.mockResolvedValueOnce({ stale: true });
    await completePullRequest(t.deps, "r1/4", false);
    expect(t.messages.find((m) => m.startsWith("warn"))).toContain("Someone pushed");
    expect(t.log).toContain("changed r1");
  });
  it("shows the refusal of the server as it is", async () => {
    const t = make();
    t.answers.steps.push(next("squash"), next(), next("confirm"));
    t.api.complete.mockRejectedValueOnce(
      new AzdoError("http", "The chosen merge type is forbidden by policy.", 403),
    );
    await completePullRequest(t.deps, "r1/4", false);
    expect(t.messages).toContain(
      "error: !4 was not completed: The chosen merge type is forbidden by policy.",
    );
  });
  it("waits for the queued merge: the PR is read until it is completed", async () => {
    const t = make();
    t.answers.steps.push(next("squash"), next(), next("confirm"));
    t.api.complete.mockResolvedValueOnce({ stale: false, pr: { ...PR, mergeStatus: "queued" } });
    t.api.pullRequest
      .mockResolvedValueOnce(PR) // the first read, before the steps
      .mockResolvedValueOnce({ ...PR })
      .mockResolvedValueOnce({ ...PR, status: "completed" });
    await completePullRequest(t.deps, "r1/4", false);
    expect(t.api.pullRequest).toHaveBeenCalledTimes(3);
    expect(t.messages).toContain("info: !4 is completed.");
  });
  it("refuses a draft, a closed PR and conflicts before opening the steps", async () => {
    for (const [pr, text] of [
      [{ isDraft: true }, "draft"],
      [{ status: "abandoned" }, "not open"],
      [{ mergeStatus: "conflicts" }, "conflicts"],
    ] as const) {
      const t = make({ pr });
      await completePullRequest(t.deps, "r1/4", false);
      expect(t.messages.join()).toContain(text);
      expect(t.specs).toHaveLength(0);
    }
  });
  it("auto-complete sets it with the same options and confirms with its own wording", async () => {
    const t = make();
    t.answers.steps.push(next("squash"), next("delete"), next("confirm"));
    await completePullRequest(t.deps, "r1/4", true);
    expect(t.specs[2]!.items([])[0]!.label).toBe(
      "When policies pass, squash merge !4 into main, delete 12-pay",
    );
    expect(t.api.setAutoComplete).toHaveBeenCalledWith("o", "r1", 4, "me", {
      mergeStrategy: "squash",
      deleteSourceBranch: true,
      transitionWorkItems: false,
    });
    expect(t.api.complete).not.toHaveBeenCalled();
    expect(t.log).toContain("changed r1");
  });
  it("picks among my open PRs when run from the palette", async () => {
    const t = make({
      ctx: {
        mine: {
          status: "known",
          value: [
            pullRequest({ id: 4, repoId: "r1" }),
            pullRequest({ id: 5, repoId: "r1", isDraft: true }),
          ],
          asOf: "t",
        },
      },
    });
    await completePullRequest(t.deps, undefined, false);
    expect(t.ui.pick.mock.calls[0]![0].items.map((i) => i.key)).toEqual(["r1/4"]);
  });
});

describe("cancelAutoComplete", () => {
  it("asks, then cancels", async () => {
    const t = make({ pr: { autoCompleteSetBy: { id: "me" } } });
    t.answers.modal.push(CANCEL_AUTO_COMPLETE);
    await cancelAutoComplete(t.deps, "r1/4");
    expect(t.api.cancelAutoComplete).toHaveBeenCalledWith("o", "r1", 4);
    expect(t.log).toContain("changed r1");
  });
  it("does nothing when it is not set or the modal is dismissed", async () => {
    const t = make();
    await cancelAutoComplete(t.deps, "r1/4");
    expect(t.messages).toContain("info: Auto-complete is not set on !4.");
    const u = make({ pr: { autoCompleteSetBy: { id: "me" } } });
    await cancelAutoComplete(u.deps, "r1/4");
    expect(u.api.cancelAutoComplete).not.toHaveBeenCalled();
  });
});

describe("restartPullRequestMerge and retargetPullRequest (020 story 2, SC-003)", () => {
  // The card was shown with these facts: the source at abcdef…, targeting feature/a, base main.
  const fact = (o: Record<string, unknown> = {}) =>
    pullRequest({
      id: 4,
      repoId: "r1",
      title: "Pay",
      sourceBranch: "12-pay",
      targetBranch: "feature/a",
      sourceCommit: "abcdef0123456789",
      ...o,
    });
  const notes = {
    behindOf: () => ({ count: 3, target: "feature/a" }),
    defaultBranch: () => "main",
  };
  const merged = pullRequest({
    id: 3,
    repoId: "r1",
    status: "completed",
    sourceBranch: "feature/a",
  });
  const ctx = (): Partial<PullRequestContext> => ({
    mine: { status: "known", value: [fact(), merged], asOf: "t" },
    notes,
  });
  const live = { targetRefName: "refs/heads/feature/a" };

  it("Restart merge: modal names the PR, one re-read, one PATCH, then the box refreshes", async () => {
    const t = make({ ctx: ctx(), pr: live });
    t.answers.modal.push(RESTART_MERGE);
    await restartPullRequestMerge(t.deps, "r1/4");
    expect(t.messages.find((m) => m.startsWith("modal:"))).toContain("Restart the merge of #4 Pay");
    expect(t.api.pullRequest).toHaveBeenCalledTimes(1);
    expect(t.api.restartMerge).toHaveBeenCalledTimes(1);
    expect(t.api.restartMerge).toHaveBeenCalledWith("o", "r1", 4);
    expect(t.log).toContain("changed r1");
    expect(t.events.map((e) => e.state)).toEqual(["busy", "done"]);
  });
  it("Restart merge: the modal counts the commits behind in singular and plural", async () => {
    for (const [count, text] of [
      [1, "stays 1 commit behind"],
      [3, "stays 3 commits behind"],
    ] as const) {
      const c = ctx();
      c.notes = { ...notes, behindOf: () => ({ count, target: "feature/a" }) };
      const t = make({ ctx: c, pr: live });
      await restartPullRequestMerge(t.deps, "r1/4");
      expect(t.messages.find((m) => m.startsWith("modal:"))).toContain(text);
    }
  });
  it("Restart merge: no write, no read and no event without the confirmation", async () => {
    const t = make({ ctx: ctx(), pr: live });
    await restartPullRequestMerge(t.deps, "r1/4");
    expect(t.api.pullRequest).not.toHaveBeenCalled();
    expect(t.api.restartMerge).not.toHaveBeenCalled();
    expect(t.events).toEqual([]);
  });
  it("Restart merge: refuses, with the reason, when the source moved since the card", async () => {
    const t = make({ ctx: ctx(), pr: { ...live, lastMergeSourceCommit: { commitId: "ffff" } } });
    t.answers.modal.push(RESTART_MERGE);
    await restartPullRequestMerge(t.deps, "r1/4");
    expect(t.api.restartMerge).not.toHaveBeenCalled();
    expect(t.events.map((e) => e.state)).toEqual(["busy", "refused"]);
    expect(t.events[1]!.message).toContain("pushed to since the card was shown");
    expect(t.messages.some((m) => m.startsWith("warn:"))).toBe(true);
  });
  it("Restart merge: a refusal of the server is failed, shown as it is", async () => {
    const t = make({ ctx: ctx(), pr: live });
    t.api.restartMerge.mockRejectedValueOnce(new Error("TF401 nope"));
    t.answers.modal.push(RESTART_MERGE);
    await restartPullRequestMerge(t.deps, "r1/4");
    expect(t.events.map((e) => e.state)).toEqual(["busy", "failed"]);
    expect(t.events[1]!.message).toContain("TF401 nope");
  });

  it("Retarget: modal says from and to, one re-read, one PATCH of the base", async () => {
    const t = make({ ctx: ctx(), pr: live });
    t.answers.modal.push(RETARGET);
    await retargetPullRequest(t.deps, "r1/4");
    expect(t.messages.find((m) => m.startsWith("modal:"))).toContain(
      "Retarget #4 Pay from feature/a to main",
    );
    expect(t.api.pullRequest).toHaveBeenCalledTimes(1);
    expect(t.api.retarget).toHaveBeenCalledTimes(1);
    expect(t.api.retarget).toHaveBeenCalledWith("o", "r1", 4, "main");
    expect(t.events.map((e) => e.state)).toEqual(["busy", "done"]);
  });
  it("Retarget: no write without the confirmation", async () => {
    const t = make({ ctx: ctx(), pr: live });
    await retargetPullRequest(t.deps, "r1/4");
    expect(t.api.retarget).not.toHaveBeenCalled();
    expect(t.api.pullRequest).not.toHaveBeenCalled();
  });
  it("Retarget: refuses when the target changed, or the source moved, since the card", async () => {
    const moved = make({ ctx: ctx(), pr: { targetRefName: "refs/heads/other" } });
    moved.answers.modal.push(RETARGET);
    await retargetPullRequest(moved.deps, "r1/4");
    expect(moved.api.retarget).not.toHaveBeenCalled();
    expect(moved.events[1]).toMatchObject({ state: "refused" });
    expect(moved.events[1]!.message).toContain("now other");
    const pushed = make({ ctx: ctx(), pr: { ...live, lastMergeSourceCommit: { commitId: "z" } } });
    pushed.answers.modal.push(RETARGET);
    await retargetPullRequest(pushed.deps, "r1/4");
    expect(pushed.api.retarget).not.toHaveBeenCalled();
    expect(pushed.events[1]).toMatchObject({ state: "refused" });
  });
  it("Retarget: a PR with no note is told so, with no modal", async () => {
    const t = make({
      ctx: { ...ctx(), mine: { status: "known", value: [fact()], asOf: "t" } },
      pr: live,
    });
    await retargetPullRequest(t.deps, "r1/4");
    expect(t.ui.modal).not.toHaveBeenCalled();
    expect(t.messages).toContain("info: #4 has no reason to be retargeted.");
  });
});

describe("showCiFailure (008 FR-005)", () => {
  const timeline = loadFixture<{ records: TimelineRecord[] }>("agile/builds/timeline-failed.json");
  const log = readFileSync(join(FIXTURES_DIR, "agile/builds/log-failed-task.txt"), "utf8");
  const failedBuild: PolicyEvaluation = {
    evaluationId: "e",
    status: "rejected",
    configuration: { isEnabled: true, isBlocking: true, type: { id: BUILD_POLICY } },
    context: { buildId: 13 },
  };

  it("reads nothing until asked, then the failed step's lines up to its error", async () => {
    const t = make();
    t.api.evaluations.mockResolvedValueOnce([failedBuild]);
    t.api.timeline.mockResolvedValueOnce(timeline.records);
    t.api.logLines.mockResolvedValueOnce(log);
    t.answers.info.push(OPEN_RUN);
    await showCiFailure(t.deps, "r1/14");
    expect(t.api.logLines).toHaveBeenCalledWith("o", "My Agile Project", 13, 6, 1, 16);
    expect(t.api.logLineCount).not.toHaveBeenCalled();
    const shown = t.log.find((l) => l.startsWith("log "))!;
    expect(shown).toContain("pull-request-14-build-13.log");
    expect(shown).toContain("Seeded failure");
    expect(t.messages).toContain('info: Build 13 failed at "Seeded check".');
    expect(t.log).toContain("open https://x/build/13");
  });
  it("asks the log length only when the step names no error line", async () => {
    const t = make();
    t.api.evaluations.mockResolvedValueOnce([failedBuild]);
    t.api.timeline.mockResolvedValueOnce(timeline.records.map((r) => ({ ...r, issues: [] })));
    t.api.logLineCount.mockResolvedValueOnce(300);
    await showCiFailure(t.deps, "r1/14");
    expect(t.api.logLines).toHaveBeenCalledWith("o", "My Agile Project", 13, 6, 201, 300);
  });
  it("says so when no failed build is named, and opens nothing", async () => {
    const t = make();
    await showCiFailure(t.deps, "r1/14");
    expect(t.messages).toContain("info: No failed build is named by the policies of !14.");
    expect(t.api.timeline).not.toHaveBeenCalled();
  });
  it("shows a read failure as such", async () => {
    const t = make();
    t.api.evaluations.mockRejectedValueOnce(new Error("offline"));
    await showCiFailure(t.deps, "r1/14");
    expect(t.messages).toContain("error: The reason the CI failed could not be read: offline");
  });
});
