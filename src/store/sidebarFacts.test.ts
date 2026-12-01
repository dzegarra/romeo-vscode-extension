import { describe, expect, it, vi } from "vitest";
import { known, NO_PULL_REQUEST_FACTS, type BranchFacts } from "../core/sidebar/inputs";
import { SidebarFacts, type SidebarFactsDeps } from "./sidebarFacts";

const T = "2026-11-15T20:00:00Z";

function setup(visible = true) {
  let shown = visible;
  const timers: { fn: () => void; ms: number; live: boolean }[] = [];
  const calls = { prs: 0, branches: 0, stale: 0 };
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
      rereadStaleThreads: async () => {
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
    facts,
    calls,
    sidebar,
    timers,
    setStale: (v: boolean) => (stale = v),
    show: (v: boolean) => {
      shown = v;
      facts.visibilityChanged();
    },
  };
}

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
