import { describe, expect, it, vi } from "vitest";
import type {
  DetailsMessage,
  DetailsViewModel,
} from "../webview/detailsProtocol";
import { DetailsPanels, isWebUrl, type PanelLike } from "./detailsPanels";

class FakePanel implements PanelLike {
  title: string;
  visible = true;
  disposed = false;
  revealed = 0;
  posted: { type: "state"; model: DetailsViewModel }[] = [];
  private received: ((m: unknown) => void)[] = [];
  private viewState: ((v: unknown) => void)[] = [];
  private disposeListeners: (() => void)[] = [];
  readonly webview = {
    postMessage: (m: { type: "state"; model: DetailsViewModel }) => {
      this.posted.push(m);
      return true;
    },
    onDidReceiveMessage: (l: (m: unknown) => void) => {
      this.received.push(l);
      return { dispose: () => undefined };
    },
  };
  constructor(title: string) {
    this.title = title;
  }
  onDidChangeViewState = (l: (v: unknown) => void) => {
    this.viewState.push(l);
    return { dispose: () => undefined };
  };
  onDidDispose = (l: () => void) => {
    this.disposeListeners.push(l);
    return { dispose: () => undefined };
  };
  reveal(): void {
    this.revealed++;
  }
  dispose(): void {
    this.disposed = true;
    for (const l of this.disposeListeners) l();
  }
  post(m: unknown): void {
    for (const l of this.received) l(m);
  }
  show(visible: boolean): void {
    this.visible = visible;
    for (const l of this.viewState) l(undefined);
  }
  get last(): DetailsViewModel | undefined {
    return this.posted.at(-1)?.model;
  }
}

const base = (id: number): DetailsViewModel =>
  ({
    status: "ready",
    header: {
      id,
      title: `T${id}`,
      type: { name: "Task" },
      breadcrumb: [],
      badges: [],
      tags: [],
      designLinks: [],
    },
    richText: [],
    actions: { more: [] },
    branches: { rows: [], canNewBranch: false },
    children: { mode: "children", rows: [], canAddTask: false, taskTypes: [] },
    beforeCompletion: { items: [] },
    dependencies: { predecessors: [], successors: [] },
    fields: { groups: [], more: [] },
    activity: { state: "notLoaded", events: [], kinds: [], spansYears: false },
    nav: { canGoBack: false, pinned: false },
  }) as DetailsViewModel;

function make() {
  const panels: FakePanel[] = [];
  const deps = {
    createPanel: vi.fn((title: string) => {
      const p = new FakePanel(title);
      panels.push(p);
      return p;
    }),
    model: vi.fn(base),
    opened: vi.fn(),
    closed: vi.fn<(ids: number[]) => void>(),
    reload: vi.fn(),
    moveState: vi.fn<(id: number, to: string, rev: number) => void>(),
    addTask: vi.fn<(id: number, title: string, taskType?: string) => void>(),
    pickTaskType:
      vi.fn<(types: readonly string[]) => Promise<string | undefined>>(),
    activityVisible: vi.fn<(id: number) => void>(),
    signIn: vi.fn(),
    openWeb: vi.fn(),
    openExternal: vi.fn(),
    onMessage: vi.fn<(id: number, m: DetailsMessage) => void>(),
    flows: {
      createBranch: vi.fn<(id: number) => void>(),
      checkout: vi.fn<(id: number) => void>(),
      createPullRequest: vi.fn<(id: number) => void>(),
      publish: vi.fn<(id: number) => void>(),
      openPullRequest: vi.fn<(id: number) => void>(),
      deleteBranch: vi.fn<(id: number) => void>(),
      branchRow: vi.fn((id: number, repoId: string, branch: string) =>
        repoId.toLowerCase() === "r1" && branch === "a"
          ? { repoId: "R1", branch }
          : undefined,
      ),
      createBranchPullRequest:
        vi.fn<
          (
            id: number,
            row: { repoId: string; branch: string },
          ) => void | Promise<void>
        >(),
      openBranchPullRequest:
        vi.fn<
          (
            id: number,
            row: { repoId: string; branch: string },
            prId: number,
          ) => void
        >(),
    },
  };
  const set = new DetailsPanels(deps);
  const ready = (p: FakePanel) => p.post({ type: "ready" });
  return { set, deps, panels, ready };
}

describe("DetailsPanels", () => {
  it("reuses one panel, pushes history and goes Back", () => {
    const { set, deps, panels, ready } = make();
    set.open(1);
    set.open(2);
    expect(panels).toHaveLength(1);
    expect(deps.opened.mock.calls.map((c) => c[0])).toEqual([1, 2]);
    ready(panels[0]!);
    expect(panels[0]!.last?.nav).toEqual({
      canGoBack: true,
      pinned: false,
      backTo: 1,
    });
    expect(panels[0]!.last?.header?.id).toBe(2);
    expect(panels[0]!.last?.id).toBe(2);
    panels[0]!.post({ type: "back" });
    expect(set.currentId).toBe(1);
    expect(panels[0]!.last?.header?.id).toBe(1);
    expect(panels[0]!.last?.nav.canGoBack).toBe(false);
    set.back();
    expect(set.currentId).toBe(1);
  });

  it("opening the shown item pushes nothing", () => {
    const { set, panels } = make();
    set.open(1);
    set.open(1);
    expect(panels).toHaveLength(1);
    expect(panels[0]!.revealed).toBe(1);
    set.back();
    expect(set.currentId).toBe(1);
  });

  it("Pin moves the item to a new panel and the reused one goes back in its history", () => {
    const { set, panels, ready } = make();
    set.open(1);
    set.open(2);
    set.pin();
    expect(panels).toHaveLength(2);
    expect(set.currentId).toBe(1);
    ready(panels[1]!);
    expect(panels[1]!.last?.header?.id).toBe(2);
    expect(panels[1]!.last?.nav).toEqual({ canGoBack: false, pinned: true });
    expect(set.openIds().sort((a, b) => a - b)).toEqual([1, 2]);
  });

  it("Pin closes the reused panel when its history is empty", () => {
    const { set, panels } = make();
    set.open(5);
    set.pin();
    expect(panels[0]!.disposed).toBe(true);
    expect(set.currentId).toBeUndefined();
    expect(set.openIds()).toEqual([5]);
    set.open(6);
    expect(panels).toHaveLength(3);
    expect(set.currentId).toBe(6);
  });

  it("opening a pinned id reveals its panel; its links open in the reused panel", () => {
    const { set, panels, ready } = make();
    set.open(5);
    set.pin();
    const pinned = panels[1]!;
    set.open(5);
    expect(pinned.revealed).toBe(1);
    expect(panels).toHaveLength(2);
    ready(pinned);
    pinned.post({ type: "open", id: 9 });
    expect(set.currentId).toBe(9);
    expect(pinned.last?.header?.id).toBe(5);
    expect(panels).toHaveLength(3);
    pinned.post({ type: "back" });
    pinned.post({ type: "pin" });
    expect(panels).toHaveLength(3);
  });

  it("closing a pinned panel forgets it", () => {
    const { set, panels } = make();
    set.open(5);
    set.pin();
    panels[1]!.dispose();
    expect(set.openIds()).toEqual([]);
    set.open(5);
    expect(set.currentId).toBe(5);
    expect(panels).toHaveLength(3);
  });

  it("Unpin without a reused panel: the pinned tab becomes the reused panel in place", () => {
    const { set, deps, panels, ready } = make();
    set.open(5);
    set.pin(); // pinned 5, no reused panel
    deps.closed.mockClear();
    ready(panels[1]!);
    panels[1]!.post({ type: "unpin" });
    expect(panels).toHaveLength(2);
    expect(panels[1]!.disposed).toBe(false);
    expect(set.currentId).toBe(5);
    expect(panels[1]!.last?.nav).toEqual({ canGoBack: false, pinned: false });
    expect(deps.closed).not.toHaveBeenCalled();
    set.open(6); // now follows what is opened
    expect(panels).toHaveLength(2);
    expect(set.currentId).toBe(6);
  });

  it("Unpin with a reused panel: the item opens there and the pinned tab closes", () => {
    const { set, deps, panels } = make();
    set.open(1);
    set.open(2);
    set.pin(); // pinned 2, reused back on 1
    deps.closed.mockClear();
    panels[1]!.post({ type: "unpin" });
    expect(panels[1]!.disposed).toBe(true);
    expect(panels[0]!.disposed).toBe(false);
    expect(panels[0]!.revealed).toBeGreaterThan(0);
    expect(set.currentId).toBe(2);
    expect(set.openIds()).toEqual([2]);
    expect(deps.closed).not.toHaveBeenCalled();
    set.back();
    expect(set.currentId).toBe(1);
  });

  it("closing the reused panel forgets its history", () => {
    const { set, panels } = make();
    set.open(1);
    set.open(2);
    panels[0]!.dispose();
    expect(set.currentId).toBeUndefined();
    set.open(3);
    expect(panels).toHaveLength(2);
    set.back();
    expect(set.currentId).toBe(3);
  });

  it("reports an id closed when no panel shows it nor keeps it in its history (T023b)", () => {
    const { set, deps, panels } = make();
    set.open(1);
    set.open(2);
    set.pin(); // 2 pinned, reused back on 1
    deps.closed.mockClear();
    panels[1]!.dispose(); // closing the pinned panel of 2
    expect(deps.closed).toHaveBeenCalledWith([2]);
  });

  it("does not report a pinned id the reused panel keeps in its Back history", () => {
    const { set, deps, panels } = make();
    set.open(1);
    set.open(2);
    set.open(1); // history [1, 2]
    set.pin(); // pinned 1; reused back on 2, history [1]
    expect(set.currentId).toBe(2);
    deps.closed.mockClear();
    panels[1]!.dispose(); // pinned 1 closes; Back may still come to 1
    expect(deps.closed).not.toHaveBeenCalled();
  });

  it("reports the id Back pops past", () => {
    const { set, deps } = make();
    set.open(1);
    set.open(2);
    deps.closed.mockClear();
    set.back();
    expect(deps.closed).toHaveBeenCalledWith([2]);
  });

  it("reports all the history of a closed reused panel except what a pinned panel shows", () => {
    const { set, deps, panels } = make();
    set.open(1);
    set.open(2);
    set.pin(); // pinned 2, reused 1
    set.open(3);
    set.open(4); // reused [1, 3] -> 4
    deps.closed.mockClear();
    panels[0]!.dispose();
    expect(deps.closed).toHaveBeenCalledTimes(1);
    expect([...deps.closed.mock.calls[0]![0]].sort((a, b) => a - b)).toEqual([
      1, 3, 4,
    ]);
    deps.closed.mockClear();
    panels[1]!.dispose();
    expect(deps.closed).toHaveBeenCalledWith([2]);
  });

  it("tracks visible ids from the view state", () => {
    const { set, panels } = make();
    const seen: number[][] = [];
    set.onDidChangeVisibleIds((ids) => seen.push(ids));
    set.open(1);
    set.open(2);
    set.pin();
    expect(set.visibleIds().sort((a, b) => a - b)).toEqual([1, 2]);
    panels[1]!.show(false);
    expect(set.visibleIds()).toEqual([1]);
    panels[1]!.show(true);
    expect(set.visibleIds().sort((a, b) => a - b)).toEqual([1, 2]);
    expect(seen.at(-1)?.sort((a, b) => a - b)).toEqual([1, 2]);
    expect(seen).toContainEqual([1]);
  });

  it("posts only to a ready, visible page, and again when it is shown", () => {
    const { set, panels, ready } = make();
    set.open(1);
    set.update();
    expect(panels[0]!.posted).toHaveLength(0);
    ready(panels[0]!);
    expect(panels[0]!.posted).toHaveLength(1);
    set.update([1]);
    set.update([2]);
    expect(panels[0]!.posted).toHaveLength(2);
    panels[0]!.show(false);
    set.update();
    expect(panels[0]!.posted).toHaveLength(2);
    panels[0]!.show(true);
    ready(panels[0]!);
    expect(panels[0]!.posted).toHaveLength(3);
    expect(panels[0]!.title).toBe("#1 T1");
  });

  it("routes reload, openWeb and openLink; drops invalid messages and other schemes", () => {
    const { set, deps, panels } = make();
    set.open(7);
    const p = panels[0]!;
    p.post({ type: "signIn" });
    expect(deps.signIn).toHaveBeenCalledTimes(1);
    p.post({ type: "reload" });
    expect(deps.reload).toHaveBeenCalledWith(7);
    p.post({ type: "openWeb" });
    p.post({ type: "openWeb", id: 8 });
    expect(deps.openWeb.mock.calls).toEqual([[7], [8]]);
    p.post({ type: "openLink", url: "https://figma.com/x" });
    p.post({ type: "openLink", url: "javascript:alert(1)" });
    p.post({ type: "openLink", url: "file:///etc/passwd" });
    p.post({ type: "open", id: -1 });
    p.post("nonsense");
    expect(deps.openExternal.mock.calls).toEqual([["https://figma.com/x"]]);
    expect(set.currentId).toBe(7);
    p.post({ type: "moveState", to: "Done", rev: 3 });
    expect(deps.moveState).toHaveBeenCalledWith(7, "Done", 3);
    expect(deps.onMessage).not.toHaveBeenCalled();
  });

  it("moveState goes with the panel's own item, and Reload asks the store again", () => {
    const { set, deps, panels } = make();
    set.open(1);
    set.open(2);
    panels[0]!.post({ type: "moveState", to: "Closed", rev: 5 });
    expect(deps.moveState).toHaveBeenLastCalledWith(2, "Closed", 5);
    set.pin();
    panels[1]!.post({ type: "moveState", to: "Active", rev: 6 });
    expect(deps.moveState).toHaveBeenLastCalledWith(2, "Active", 6);
    panels[1]!.post({ type: "reload" });
    expect(deps.reload).toHaveBeenLastCalledWith(2);
    panels[0]!.post({ type: "moveState", to: 3, rev: 5 }); // not valid: dropped
    expect(deps.moveState).toHaveBeenCalledTimes(2);
  });

  it("a task's state move goes with the task's id (012 US5)", () => {
    const { set, deps, panels } = make();
    set.open(7);
    panels[0]!.post({ type: "moveState", id: 31, to: "Done", rev: 4 });
    expect(deps.moveState).toHaveBeenLastCalledWith(31, "Done", 4);
    panels[0]!.post({ type: "moveState", to: "Done", rev: 4 });
    expect(deps.moveState).toHaveBeenLastCalledWith(7, "Done", 4);
  });

  it("addTask goes to the store at once with one task type, or with the page's own", () => {
    const { set, deps, panels } = make();
    set.open(7);
    panels[0]!.post({ type: "addTask", title: "Write it" });
    panels[0]!.post({ type: "addTask", title: "Fix it", taskType: "Bug task" });
    expect(deps.pickTaskType).not.toHaveBeenCalled();
    expect(deps.addTask.mock.calls).toEqual([
      [7, "Write it", undefined],
      [7, "Fix it", "Bug task"],
    ]);
  });

  it("addTask with several task types asks first; cancelled writes nothing", async () => {
    const { set, deps, panels } = make();
    deps.model.mockImplementation((id: number) => ({
      ...base(id),
      children: {
        mode: "tasks",
        rows: [],
        canAddTask: true,
        taskTypes: ["Task", "Chore"],
      } as never,
    }));
    set.open(7);
    deps.pickTaskType
      .mockResolvedValueOnce("Chore")
      .mockResolvedValueOnce(undefined);
    panels[0]!.post({ type: "addTask", title: "One" });
    await vi.waitFor(() =>
      expect(deps.addTask).toHaveBeenCalledWith(7, "One", "Chore"),
    );
    expect(deps.pickTaskType).toHaveBeenCalledWith(["Task", "Chore"]);
    panels[0]!.post({ type: "addTask", title: "Two" });
    await vi.waitFor(() => expect(deps.pickTaskType).toHaveBeenCalledTimes(2));
    await Promise.resolve();
    expect(deps.addTask).toHaveBeenCalledTimes(1);
  });

  it("activityVisible reaches the store with the panel's item", () => {
    const { set, deps, panels } = make();
    set.open(7);
    panels[0]!.post({ type: "activityVisible" });
    expect(deps.activityVisible).toHaveBeenCalledWith(7);
    expect(deps.onMessage).not.toHaveBeenCalled();
  });

  it("isWebUrl accepts http and https only", () => {
    expect(isWebUrl("http://a.b")).toBe(true);
    expect(isWebUrl("mailto:a@b.c")).toBe(false);
    expect(isWebUrl("not a url")).toBe(false);
  });

  it("dispose closes every panel", () => {
    const { set, panels } = make();
    set.open(1);
    set.pin();
    set.open(2);
    set.dispose();
    expect(panels.every((p) => p.disposed)).toBe(true);
  });

  it("routes the page's action to the flow of the panel's item, then draws again", async () => {
    const { set, deps, panels, ready } = make();
    set.open(7);
    const p = panels[0]!;
    ready(p);
    const names = [
      "createBranch",
      "checkout",
      "createPullRequest",
      "publish",
      "openPullRequest",
      "deleteBranch",
    ] as const;
    for (const action of names) {
      const before = p.posted.length;
      p.post({ type: "action", action });
      expect(deps.flows[action]).toHaveBeenCalledWith(7);
      await Promise.resolve();
      await Promise.resolve();
      expect(p.posted.length).toBeGreaterThan(before);
    }
    expect(deps.onMessage).not.toHaveBeenCalled();
  });

  it("routes newBranch to the createBranch flow of the panel's item, then draws again", async () => {
    const { set, deps, panels, ready } = make();
    set.open(7);
    const p = panels[0]!;
    ready(p);
    const before = p.posted.length;
    p.post({ type: "action", action: "newBranch" });
    expect(deps.flows.createBranch).toHaveBeenCalledWith(7);
    await Promise.resolve();
    await Promise.resolve();
    expect(p.posted.length).toBeGreaterThan(before);
  });

  it("an action whose flow fails still draws again, and never throws", async () => {
    const { set, deps, panels, ready } = make();
    set.open(7);
    ready(panels[0]!);
    deps.flows.publish.mockRejectedValue(new Error("boom"));
    const before = panels[0]!.posted.length;
    panels[0]!.post({ type: "action", action: "publish" });
    await new Promise((r) => setTimeout(r, 0));
    expect(panels[0]!.posted.length).toBeGreaterThan(before);
  });

  describe("branchAction (013)", () => {
    const rowsModel = (id: number): DetailsViewModel => ({
      ...base(id),
      branches: {
        rows: [
          { name: "a", repoId: "R1", canCreatePullRequest: true },
          { name: "b", repoId: "R1", canCreatePullRequest: true },
        ],
        canNewBranch: true,
      },
    });
    const msg = (over: Record<string, unknown> = {}) => ({
      type: "branchAction",
      action: "createPullRequest",
      repoId: "r1",
      branch: "a",
      ...over,
    });

    it("ignores a row that is not the item's", async () => {
      const { set, deps, panels, ready } = make();
      set.open(7);
      ready(panels[0]!);
      panels[0]!.post(msg({ branch: "zzz" }));
      panels[0]!.post(msg({ repoId: "other" }));
      panels[0]!.post(
        msg({ action: "openPullRequest", branch: "zzz", prId: 3 }),
      );
      await Promise.resolve();
      expect(deps.flows.createBranchPullRequest).not.toHaveBeenCalled();
      expect(deps.flows.openBranchPullRequest).not.toHaveBeenCalled();
    });

    it("runs the flow with the row and marks it creating while it runs", async () => {
      const { set, deps, panels, ready } = make();
      deps.model.mockImplementation(rowsModel);
      let finish: () => void = () => undefined;
      deps.flows.createBranchPullRequest.mockImplementation(
        () => new Promise<void>((r) => (finish = r)),
      );
      set.open(7);
      ready(panels[0]!);
      panels[0]!.post(msg());
      expect(deps.flows.createBranchPullRequest).toHaveBeenCalledWith(7, {
        repoId: "R1",
        branch: "a",
      });
      expect(panels[0]!.last?.branches.rows.map((r) => r.creating)).toEqual([
        true,
        undefined,
      ]);
      finish();
      await new Promise((r) => setTimeout(r, 0));
      expect(panels[0]!.last?.branches.rows.map((r) => r.creating)).toEqual([
        undefined,
        undefined,
      ]);
    });

    it("clears the mark when the flow throws", async () => {
      const { set, deps, panels, ready } = make();
      deps.model.mockImplementation(rowsModel);
      deps.flows.createBranchPullRequest.mockRejectedValue(new Error("boom"));
      set.open(7);
      ready(panels[0]!);
      panels[0]!.post(msg());
      await new Promise((r) => setTimeout(r, 0));
      expect(
        panels[0]!.last?.branches.rows.every((r) => r.creating === undefined),
      ).toBe(true);
    });

    it("opens the pull request of the row", async () => {
      const { set, deps, panels, ready } = make();
      set.open(7);
      ready(panels[0]!);
      panels[0]!.post(msg({ action: "openPullRequest", prId: 3 }));
      await Promise.resolve();
      expect(deps.flows.openBranchPullRequest).toHaveBeenCalledWith(
        7,
        { repoId: "R1", branch: "a" },
        3,
      );
    });
  });
});
