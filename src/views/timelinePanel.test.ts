import { describe, expect, it, vi } from "vitest";
import type { TimelineHostMessage } from "../webview/timelineProtocol";
import { LOADING_MODEL, TimelinePanel, type TimelinePanelLike } from "./timelinePanel";

class FakePanel implements TimelinePanelLike {
  visible = true;
  disposed = false;
  revealed = 0;
  posted: TimelineHostMessage[] = [];
  private received: ((m: unknown) => void)[] = [];
  private viewState: ((v: unknown) => void)[] = [];
  private disposeListeners: (() => void)[] = [];
  readonly webview = {
    postMessage: (m: TimelineHostMessage) => {
      this.posted.push(m);
      return true;
    },
    onDidReceiveMessage: (l: (m: unknown) => void) => {
      this.received.push(l);
      return { dispose: () => undefined };
    },
  };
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
}

function setup(onMessage = vi.fn(), stored?: unknown) {
  const panels: FakePanel[] = [];
  const widthsSeen: number[] = [];
  const setWidth = vi.fn();
  const panel = new TimelinePanel({
    labelWidth: { get: () => stored, set: setWidth },
    createPanel: (w) => {
      widthsSeen.push(w);
      const p = new FakePanel();
      panels.push(p);
      return p;
    },
    onMessage,
  });
  return { panel, panels, onMessage, setWidth, widthsSeen };
}

describe("the Sprint timeline's panel (014 T011)", () => {
  it("is one reused panel: the second open brings it forward", () => {
    const { panel, panels } = setup();
    panel.open();
    panel.open();
    expect(panels).toHaveLength(1);
    expect(panels[0]?.revealed).toBe(1);
  });

  it("posts the lanes of the watched branches after the model, and on their own", () => {
    const lane = { id: "r|main", label: "Pipelines on main", spans: [], merges: [], culprits: [] };
    const panels: FakePanel[] = [];
    const panel = new TimelinePanel({
      createPanel: () => panels[panels.push(new FakePanel()) - 1] as FakePanel,
      branchLanes: () => [lane],
    });
    panel.open();
    panels[0]?.post({ type: "ready" });
    expect(panels[0]?.posted).toEqual([
      { type: "model", seq: 1, model: LOADING_MODEL },
      { type: "branchLanes", lanes: [lane] },
    ]);
    panels[0]!.posted = [];
    panel.updateLanes();
    expect(panels[0]?.posted).toEqual([{ type: "branchLanes", lanes: [lane] }]);
  });

  it("sends the model on ready, not before", () => {
    const { panel, panels } = setup();
    panel.open();
    panel.update();
    expect(panels[0]?.posted).toEqual([]);
    panels[0]?.post({ type: "ready" });
    expect(panels[0]?.posted).toEqual([{ type: "model", seq: 1, model: LOADING_MODEL }]);
  });

  it("posts nothing while hidden and waits for the new page's ready", () => {
    const { panel, panels } = setup();
    panel.open();
    const p = panels[0]!;
    p.post({ type: "ready" });
    p.show(false);
    panel.update();
    panel.patch([]);
    expect(p.posted).toHaveLength(1);
    p.show(true);
    panel.update();
    expect(p.posted).toHaveLength(1);
    p.post({ type: "ready" });
    expect(p.posted).toHaveLength(2);
    panel.patch([]);
    expect(p.posted.at(-1)).toEqual({ type: "rowsPatch", rows: [] });
  });

  it("reveal opens the tab and tells the page once it is ready", () => {
    const { panel, panels } = setup();
    panel.reveal(24);
    expect(panels).toHaveLength(1);
    expect(panels[0]?.posted).toEqual([]);
    panels[0]?.post({ type: "ready" });
    expect(panels[0]?.posted).toEqual([
      { type: "model", seq: 1, model: LOADING_MODEL },
      { type: "reveal", id: 24 },
    ]);
    // Open and ready: told at once, and the tab comes forward.
    panel.reveal(31);
    expect(panels[0]?.posted.at(-1)).toEqual({ type: "reveal", id: 31 });
    expect(panels[0]?.revealed).toBe(1);
  });

  it("routes valid messages and drops the rest", () => {
    const { panel, panels, onMessage } = setup();
    panel.open();
    panels[0]?.post({ type: "openItem", id: 5 });
    panels[0]?.post({ type: "openItem", id: "5" });
    panels[0]?.post({ type: "eval" });
    expect(onMessage).toHaveBeenCalledTimes(1);
    expect(onMessage).toHaveBeenCalledWith({ type: "openItem", id: 5 });
  });

  it("tells when it shows and hides, and opens a new tab after it was closed", () => {
    const { panel, panels } = setup();
    const seen = vi.fn();
    panel.onDidChangeVisible(seen);
    panel.open();
    panels[0]?.show(false);
    panels[0]?.dispose();
    expect(seen.mock.calls.map((c) => c[0])).toEqual([true, false, false]);
    expect(panel.isOpen).toBe(false);
    panel.open();
    expect(panels).toHaveLength(2);
  });
});

describe("the panel routes the pull request messages (014 T026)", () => {
  it("passes expand, hoverPr, openPr and createPr on, and drops malformed ones", () => {
    const { panel, panels, onMessage } = setup();
    panel.open();
    const p = panels[0]!;
    p.post({ type: "ready" });
    p.post({ type: "expand", ids: ["12", "13"] });
    p.post({ type: "hoverPr", key: "77" });
    p.post({ type: "openPr", key: "77" });
    p.post({ type: "createPr", taskId: 5 });
    p.post({ type: "hoverPr", key: 77 });
    p.post({ type: "createPr", taskId: "5" });
    expect(onMessage.mock.calls.map((c) => c[0])).toEqual([
      { type: "expand", ids: ["12", "13"] },
      { type: "hoverPr", key: "77" },
      { type: "openPr", key: "77" },
      { type: "createPr", taskId: 5 },
    ]);
  });
});

describe("the label column's width (014 T040)", () => {
  it("gives the stored width to a new tab, the default when nothing valid is stored", () => {
    const a = setup(undefined, 420);
    a.panel.open();
    expect(a.widthsSeen).toEqual([420]);
    const b = setup(undefined, "wide");
    b.panel.open();
    expect(b.widthsSeen).toEqual([300]);
  });

  it("stores a valid setLabelWidth itself and does not pass it on; drops a bad one", () => {
    const { panel, panels, onMessage, setWidth } = setup();
    panel.open();
    panels[0]?.post({ type: "setLabelWidth", width: 380 });
    panels[0]?.post({ type: "setLabelWidth", width: 50 });
    panels[0]?.post({ type: "setLabelWidth", width: "380" });
    expect(setWidth.mock.calls).toEqual([[380]]);
    expect(onMessage).not.toHaveBeenCalled();
  });
});

describe("the panel routes the whole-team messages (015 US1)", () => {
  it("passes setScope, togglePerson, toggleTeam, clearPeople, openPeople and retryTeam on, and drops malformed ones", () => {
    const { panel, panels, onMessage } = setup();
    panel.open();
    const p = panels[0]!;
    p.post({ type: "ready" });
    p.post({ type: "setScope", scope: "team" });
    p.post({ type: "togglePerson", person: { id: "p1", name: "Ann Lee" } });
    p.post({ type: "toggleTeam", team: { id: "t1", name: "Alpha", projectId: "pr1" } });
    p.post({ type: "clearPeople" });
    p.post({ type: "openPeople" });
    p.post({ type: "retryTeam" });
    p.post({ type: "setScope", scope: "everyone" });
    p.post({ type: "togglePerson", person: { id: "p1" } });
    p.post({ type: "toggleTeam", team: { id: 1, name: "Alpha", projectId: "pr1" } });
    expect(onMessage.mock.calls.map((c) => c[0])).toEqual([
      { type: "setScope", scope: "team" },
      { type: "togglePerson", person: { id: "p1", name: "Ann Lee" } },
      { type: "toggleTeam", team: { id: "t1", name: "Alpha", projectId: "pr1" } },
      { type: "clearPeople" },
      { type: "openPeople" },
      { type: "retryTeam" },
    ]);
  });

  it("passes foldPerson and foldPersonSection on (015 US2), and drops malformed ones", () => {
    const { panel, panels, onMessage } = setup();
    panel.open();
    const p = panels[0]!;
    p.post({ type: "ready" });
    p.post({ type: "foldPerson", id: "p1" });
    p.post({ type: "foldPersonSection", id: "p1", section: "done", folded: false });
    p.post({ type: "foldPerson" });
    p.post({ type: "foldPersonSection", id: "p1", section: "nope", folded: false });
    p.post({ type: "foldPersonSection", id: "p1", section: "done" });
    expect(onMessage.mock.calls.map((c) => c[0])).toEqual([
      { type: "foldPerson", id: "p1" },
      { type: "foldPersonSection", id: "p1", section: "done", folded: false },
    ]);
  });

  it("the loading model is Mine with nobody chosen", () => {
    expect(LOADING_MODEL.scope).toBe("mine");
    expect(LOADING_MODEL.people).toEqual({ count: 0, teams: [], people: [] });
  });
});
