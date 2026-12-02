import { describe, expect, it, vi } from "vitest";
import { known, NO_PULL_REQUEST_FACTS, type BranchFacts } from "../core/sidebar/inputs";
import { SidebarFacts, type SidebarFactsDeps } from "./sidebarFacts";

const T = "2026-11-15T20:00:00Z";

function setup(visible = true) {
  let shown = visible;
  const timers: { fn: () => void; ms: number; live: boolean }[] = [];
  const calls = { prs: 0, branches: 0, stale: 0 };
  const forgot = { n: 0 };
  let stale = true;
  const sidebar = {
    setPullRequestFacts: vi.fn(),
    setReviewFacts: vi.fn(),
    setBranchFacts: vi.fn(),
  };
  const deps: SidebarFactsDeps = {
    prs: {
      refresh: async () => {
        calls.prs++;
        return { mine: known([], T), linked: known({}, T) };
      },
      rereadStale: async () => {
        calls.stale++;
        return stale;
      },
      value: { mine: known([], T), linked: known({}, T) },
      active: known({ prs: [], complete: true }, T),
      factOf: () => undefined,
      factOfAnswer: () => {
        throw new Error("no PR in this test");
      },
      reviewInputs: () => undefined,
      reviewedClosed: known([], T),
    },
    branches: {
      forgetFailedRefs: () => {
        forgot.n++;
      },
      update: async () => {
        calls.branches++;
        return { exists: known({}, T) } as unknown as BranchFacts;
      },
    },
    sidebar,
    context: () => ({
      connection: { org: "o", project: "p", projectId: "pid" },
      meId: "me",
      cards: [],
      git: { kind: "none" },
    }),
    visible: () => shown,
    every: (fn, ms) => {
      const t = { fn, ms, live: true };
      timers.push(t);
      return { dispose: () => (t.live = false) };
    },
  };
  const facts = new SidebarFacts(deps);
  return {
    deps,
    facts,
    calls,
    forgot,
    sidebar,
    timers,
    setStale: (v: boolean) => (stale = v),
    show: (v: boolean) => {
      shown = v;
      facts.visibilityChanged();
    },
  };
}

const baseDeps = (): SidebarFactsDeps => setup().deps;

describe("SidebarFacts: the linked work items read up front (canvas v208)", () => {
  it("asks the store for the PRs' linked ids with the ids the list holds, once per cycle", async () => {
    const readUpFront = vi.fn(async () => undefined);
    const fact = { workItemIds: [24, 31] } as never;
    const facts = new SidebarFacts({
      ...baseDeps(),
      prs: {
        ...baseDeps().prs,
        refresh: async () => ({ mine: known([fact], T), linked: known({}, T) }),
      },
      linked: { readUpFront },
      context: () => ({
        connection: { org: "o", project: "p", projectId: "pid" },
        meId: "me",
        cards: [{ id: 24, branchRefs: [], pullRequestRefs: [] }],
        git: { kind: "none" },
      }),
    });
    await facts.refresh();
    expect(readUpFront).toHaveBeenCalledTimes(1);
    expect(readUpFront).toHaveBeenCalledWith("o", [24, 31], new Set([24]));
  });
});

describe("SidebarFacts (010 T041, FR-011)", () => {
  it("refreshes 008, 009 and 007 and hands their facts to the sidebar store", async () => {
    const { facts, calls, sidebar } = setup();
    await facts.refresh();
    expect(calls).toEqual({ prs: 1, branches: 1, stale: 0 });
    expect(sidebar.setPullRequestFacts).toHaveBeenCalledOnce();
    expect(sidebar.setReviewFacts).toHaveBeenCalledWith({
      waiting: known([], T),
      reviewed: known([], T),
    });
    expect(sidebar.setBranchFacts).toHaveBeenCalledOnce();
  });

  it("the PRs tab shown publishes the PR and review facts, with no list or branch call", async () => {
    const { facts, calls, sidebar } = setup();
    await facts.prsTabShown();
    expect(calls).toEqual({ prs: 0, branches: 0, stale: 1 });
    expect(sidebar.setPullRequestFacts).toHaveBeenCalledOnce();
    expect(sidebar.setReviewFacts).toHaveBeenCalledOnce();
    expect(sidebar.setBranchFacts).not.toHaveBeenCalled();
  });

  it("the PRs tab shown with nothing re-read publishes nothing; hidden sidebar asks nothing", async () => {
    const s = setup();
    s.setStale(false);
    await s.facts.prsTabShown();
    expect(s.sidebar.setPullRequestFacts).not.toHaveBeenCalled();
    const h = setup(false);
    await h.facts.prsTabShown();
    expect(h.calls).toEqual({ prs: 0, branches: 0, stale: 0 });
  });

  it("hidden: nothing is read", async () => {
    const { facts, calls } = setup(false);
    await facts.refresh();
    expect(calls).toEqual({ prs: 0, branches: 0, stale: 0 });
  });

  it("hidden but asked for (the details panel's Reload): read once", async () => {
    const { facts, calls } = setup(false);
    await facts.refresh({ asked: true });
    await facts.refresh();
    expect(calls).toEqual({ prs: 1, branches: 1, stale: 0 });
  });

  it("not connected: the facts are reset, nothing is read", async () => {
    const { facts, calls, sidebar } = setup();
    (facts as unknown as { deps: SidebarFactsDeps }).deps.context = () => undefined;
    await facts.refresh();
    expect(calls.prs).toBe(0);
    expect(sidebar.setPullRequestFacts).toHaveBeenCalledWith(NO_PULL_REQUEST_FACTS);
  });

  it("polls every 120 s while visible; the poll stops when hidden and starts again when shown", async () => {
    const { timers, show } = setup(false);
    show(true);
    expect(timers.filter((t) => t.live).map((t) => t.ms)).toEqual([120_000]);
    show(false);
    expect(timers.filter((t) => t.live)).toHaveLength(0);
    show(true);
    expect(timers.filter((t) => t.live)).toHaveLength(1);
  });

  it("a git change only recomputes the branch facts", async () => {
    const { facts, calls } = setup();
    await facts.gitChanged();
    expect(calls).toEqual({ prs: 0, branches: 1, stale: 0 });
  });

  it("retry reads only the failed source, and nothing while a cycle runs (019 FR-011)", async () => {
    const a = setup();
    await a.facts.retry("branches");
    expect(a.calls).toEqual({ prs: 0, branches: 1, stale: 0 });
    const b = setup();
    await b.facts.retry("reviews");
    await b.facts.retry("pullRequests");
    expect(b.calls).toEqual({ prs: 2, branches: 0, stale: 0 });
    expect(b.sidebar.setBranchFacts).not.toHaveBeenCalled();
    const c = setup();
    const running = c.facts.refresh();
    await c.facts.retry("reviews");
    await running;
    expect(c.calls).toEqual({ prs: 1, branches: 1, stale: 0 });
  });

  it("only a branches Retry forgets the failed refs; a cycle and a git change never do (019 FR-011)", async () => {
    const h = setup();
    await h.facts.refresh();
    await h.facts.gitChanged();
    await h.facts.retry("reviews");
    await h.facts.retry("pullRequests");
    expect(h.forgot.n).toBe(0);
    await h.facts.retry("branches");
    expect(h.forgot.n).toBe(1);
  });

  it("refreshes do not overlap: one more runs after the current one", async () => {
    const { facts, calls } = setup();
    await Promise.all([facts.refresh(), facts.refresh(), facts.refresh()]);
    expect(calls.prs).toBe(2);
  });

  it("a tab switch makes no request: the page switches tabs alone", async () => {
    // Tabs are UI state of the page (webview state): the host sees no message for them, so
    // nothing here runs. The facts are only refreshed by list changes, visibility and the poll.
    const { calls } = setup();
    expect(calls).toEqual({ prs: 0, branches: 0, stale: 0 });
  });
});

// Retry shares the run loop of the cycle, and no answer outlives its context (019 FR-011).
describe("SidebarFacts retry: serialization, stale answers, rejections", () => {
  type Mut = {
    prs: { refresh: (...a: unknown[]) => Promise<unknown> };
    branches: { update: (...a: unknown[]) => Promise<unknown> };
    context: () => unknown;
  };
  const wire = (h: ReturnType<typeof setup>) => (h.facts as unknown as { deps: Mut }).deps as Mut;
  const deferred = <T>() => {
    let resolve!: (v: T) => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise<T>((a, b) => {
      resolve = a;
      reject = b;
    });
    return { promise, resolve, reject };
  };
  const PRS = { mine: known([], T), linked: known({}, T) };
  const BR = { exists: known({}, T) } as unknown as BranchFacts;
  const ctxOf = (project = "p", meId = "me") => ({
    connection: { org: "o", project, projectId: project },
    meId,
    cards: [],
    git: { kind: "none" },
  });

  it("a second retry during a retry starts no read; a refresh runs one full cycle right after", async () => {
    const h = setup();
    const d = wire(h);
    const gate = deferred<unknown>();
    let reads = 0;
    d.prs.refresh = async () => {
      reads++;
      return reads === 1 ? gate.promise : PRS;
    };
    const first = h.facts.retry("reviews");
    await h.facts.retry("reviews");
    const tick = h.facts.refresh();
    const tick2 = h.facts.refresh();
    expect(reads).toBe(1);
    gate.resolve(PRS);
    await Promise.all([first, tick, tick2]);
    // The retry's read, then exactly one cycle (reviews and branches).
    expect(reads).toBe(2);
    expect(h.calls.branches).toBe(1);
  });

  it("retry resolves when its own read ends, not after the cycle queued behind it", async () => {
    const h = setup();
    const d = wire(h);
    const first = deferred<unknown>();
    const second = deferred<unknown>();
    let n = 0;
    d.prs.refresh = async () => (++n === 1 ? first.promise : second.promise);
    let retried = false;
    const r = h.facts.retry("reviews").then(() => (retried = true));
    const queued = h.facts.refresh();
    first.resolve(PRS);
    await r;
    // The queued cycle has started its read (n = 2) but has not ended.
    expect(retried).toBe(true);
    expect(n).toBe(2);
    expect(h.sidebar.setPullRequestFacts).toHaveBeenCalledTimes(1);
    second.resolve(PRS);
    await queued;
  });

  it("retry resolves at once when refused, hidden or without a context; and after a rejection", async () => {
    const h = setup();
    const d = wire(h);
    const gate = deferred<unknown>();
    d.prs.refresh = async () => gate.promise;
    const running = h.facts.retry("reviews");
    await expect(h.facts.retry("pullRequests")).resolves.toBeUndefined(); // refused
    gate.reject(new Error("boom"));
    await expect(running).resolves.toBeUndefined();
    d.context = () => undefined;
    await expect(h.facts.retry("reviews")).resolves.toBeUndefined();
    const hidden = setup(false);
    await expect(hidden.facts.retry("branches")).resolves.toBeUndefined();
    expect(hidden.calls.branches).toBe(0);
  });

  it("asked survives a retry: the follow-up cycle reads even hidden, also when the retry rejects", async () => {
    const h = setup(false);
    const d = wire(h);
    // Hidden: retry reads nothing, so make it visible for the retry, then hide.
    let shown = true;
    (h.facts as unknown as { deps: { visible: () => boolean } }).deps.visible = () => shown;
    const gate = deferred<unknown>();
    let n = 0;
    d.prs.refresh = async () => {
      n++;
      if (n === 1) return gate.promise;
      return PRS;
    };
    const r = h.facts.retry("pullRequests");
    shown = false;
    const asked = h.facts.refresh({ asked: true });
    gate.reject(new Error("boom"));
    await r;
    await asked;
    expect(n).toBe(2);
    expect(h.calls.branches).toBe(1);
  });

  it("retry never rejects: prs.refresh or branches.update rejecting leaves running cleared", async () => {
    const h = setup();
    const d = wire(h);
    d.prs.refresh = async () => {
      throw new Error("prs");
    };
    await expect(h.facts.retry("reviews")).resolves.toBeUndefined();
    d.branches.update = async () => {
      throw new Error("branches");
    };
    await expect(h.facts.retry("branches")).resolves.toBeUndefined();
    // Not stuck: a later refresh reads again (and keeps its own rejection behavior).
    d.prs.refresh = async () => PRS;
    d.branches.update = async () => BR;
    await h.facts.refresh();
    expect(h.sidebar.setBranchFacts).toHaveBeenCalledTimes(1);
  });

  it("hands the branch store the source branches of my active PRs", async () => {
    const h = setup();
    const d = wire(h);
    const pr = (id: number, sourceBranch: string, status: string) => ({
      key: `r1/${id}`,
      repoId: "r1",
      sourceBranch,
      status,
    });
    d.prs.refresh = async () => ({
      mine: known([pr(1, "a", "active"), pr(2, "b", "completed")], T),
      linked: known({}, T),
    });
    let seen: unknown;
    d.branches.update = async (input: unknown) => {
      seen = (input as { prBranches: unknown }).prBranches;
      return BR;
    };
    await h.facts.refresh();
    expect(seen).toEqual([{ repoId: "r1", branch: "a" }]);
  });

  it("an older branch answer does not overwrite a newer one", async () => {
    const h = setup();
    const d = wire(h);
    const slow = deferred<unknown>();
    const fast = { exists: known({ a: 1 }, T) } as unknown as BranchFacts;
    let n = 0;
    d.branches.update = async () => (++n === 1 ? slow.promise : fast);
    const older = h.facts.retry("branches");
    await h.facts.gitChanged();
    slow.resolve(BR);
    await older;
    expect(h.sidebar.setBranchFacts).toHaveBeenCalledTimes(1);
    expect(h.sidebar.setBranchFacts).toHaveBeenCalledWith(fast);
  });

  it.each([
    ["project switch", () => ctxOf("other")],
    ["sign-out", () => undefined],
  ])("an answer after a %s publishes nothing", async (_n, next) => {
    for (const run of [
      (f: SidebarFacts) => f.retry("reviews"),
      (f: SidebarFacts) => f.retry("branches"),
      (f: SidebarFacts) => f.gitChanged(),
      (f: SidebarFacts) => f.refresh(),
    ]) {
      const h = setup();
      const d = wire(h);
      const gate = deferred<unknown>();
      d.prs.refresh = async () => gate.promise;
      d.branches.update = async () => gate.promise;
      d.context = () => ctxOf();
      const p = run(h.facts);
      d.context = next;
      gate.resolve(PRS);
      await p;
      expect(h.sidebar.setPullRequestFacts).not.toHaveBeenCalled();
      expect(h.sidebar.setBranchFacts).not.toHaveBeenCalled();
      expect((h.facts as unknown as { lastMine?: unknown }).lastMine).toBeUndefined();
    }
  });
});
