import { describe, expect, it, vi } from "vitest";
import {
  PrNotifier,
  prActions,
  TASK_CATEGORY,
  type OfferItem,
  type PrNotification,
  type PrPickItem,
} from "./prNotifier";

const ev = (prKey: string, kind = "comments", text = `${prKey} ${kind}`): PrNotification => ({
  kind,
  prKey,
  text,
});

function setup(answer?: string, buttonsOf?: (k: string) => string[]) {
  const shown: { text: string; buttons: string[] }[] = [];
  const ui = {
    show: vi.fn(async (text: string, buttons: string[]) => {
      shown.push({ text, buttons });
      return answer;
    }),
    pick: vi.fn(async (items: PrPickItem[]) => items[1]),
  };
  const open = vi.fn();
  const onButton = vi.fn();
  const notifier = new PrNotifier({ ui, open, onButton, ...(buttonsOf ? { buttonsOf } : {}) });
  return { notifier, shown, ui, open, onButton };
}

describe("PrNotifier (052 FR-011)", () => {
  it("shows nothing for no events", async () => {
    const { notifier, ui } = setup();
    await notifier.notify([]);
    expect(ui.show).not.toHaveBeenCalled();
  });

  it("groups the events of one PR into one notification with Open PR", async () => {
    const { notifier, shown } = setup();
    await notifier.notify([
      ev("a/1", "comments", "!1 T: 2 new comments"),
      ev("a/1", "vote", "!1 T: voted"),
    ]);
    expect(shown).toEqual([{ text: "!1 T: 2 new comments · !1 T: voted", buttons: ["Open PR"] }]);
  });

  it("one notification per PR up to three, with the per-kind buttons once", async () => {
    const { notifier, shown } = setup(undefined, (k) => (k === "dueSoon" ? ["Checkout"] : []));
    await notifier.notify([ev("a/1", "dueSoon"), ev("a/1", "dueSoon", "x"), ev("a/2"), ev("a/3")]);
    expect(shown).toHaveLength(3);
    expect(shown[0]!.buttons).toEqual(["Open PR", "Checkout"]);
    expect(shown[1]!.buttons).toEqual(["Open PR"]);
  });

  it("Open PR opens the PR; another button goes to the hook with the kinds", async () => {
    const a = setup("Open PR");
    await a.notifier.notify([ev("a/1")]);
    expect(a.open).toHaveBeenCalledWith("a/1");
    const b = setup("Checkout", () => ["Checkout"]);
    await b.notifier.notify([ev("a/1", "dueSoon")]);
    expect(b.open).not.toHaveBeenCalled();
    expect(b.onButton).toHaveBeenCalledWith("Checkout", "a/1", ["dueSoon"], [ev("a/1", "dueSoon")]);
  });

  it("dismissing a notification does nothing", async () => {
    const { notifier, open, onButton } = setup(undefined);
    await notifier.notify([ev("a/1")]);
    expect(open).not.toHaveBeenCalled();
    expect(onButton).not.toHaveBeenCalled();
  });

  it("more than 3 PRs: one summary; Show opens a picker and the pick opens that PR", async () => {
    const { notifier, shown, ui, open } = setup("Show");
    await notifier.notify([ev("a/1"), ev("a/2"), ev("a/3"), ev("a/4"), ev("a/4", "vote")]);
    expect(shown).toEqual([{ text: "4 pull requests need you", buttons: ["Show"] }]);
    expect(ui.pick).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith("a/2");
  });

  it("the summary dismissed shows no picker", async () => {
    const { notifier, ui } = setup(undefined);
    await notifier.notify([ev("a/1"), ev("a/2"), ev("a/3"), ev("a/4")]);
    expect(ui.pick).not.toHaveBeenCalled();
  });

  it("a failing UI does not break the next poll", async () => {
    const { notifier, ui } = setup();
    ui.show.mockRejectedValueOnce(new Error("x"));
    await notifier.notify([ev("a/1")]);
    await notifier.notify([ev("a/2")]);
    expect(ui.show).toHaveBeenCalledTimes(2);
  });
});

describe("prActions (052 FR-006, FR-007, FR-008)", () => {
  const model = {
    typeCategory: (t: string) => (t === "Chore" ? TASK_CATEGORY : "Other"),
    stateCategory: (_t: string, s: string) =>
      s === "Finished" ? "Completed" : s === "Dropped" ? "Removed" : "InProgress",
    firstCompletedState: (_t: string) => "Finished",
  };
  function actions(items: OfferItem[] = []) {
    const d = {
      command: vi.fn(),
      checkout: vi.fn(),
      linkedItemIds: vi.fn(async () => items.map((i) => i.id)),
      readItems: vi.fn(async () => items),
      model,
      setState: vi.fn(async () => {}),
      deleteBranch: vi.fn(async () => {}),
      openTask: vi.fn(),
      message: vi.fn(),
    };
    return { d, a: prActions(d) };
  }
  const note = (kind: string, extra: Partial<PrNotification> = {}): PrNotification => ({
    kind,
    prKey: "a/1",
    text: "t",
    ...extra,
  });

  it("offers the buttons of each kind", () => {
    const { a } = actions();
    expect(a.buttonsOf!("readyToMerge", note("readyToMerge"))).toEqual(["Complete…"]);
    expect(a.buttonsOf!("dueSoon", note("dueSoon", { inOpenRepo: true }))).toEqual(["Checkout"]);
    expect(a.buttonsOf!("requested", note("requested", { inOpenRepo: true }))).toEqual([
      "Checkout",
    ]);
    expect(a.buttonsOf!("dueSoon", note("dueSoon"))).toEqual([]);
    expect(a.buttonsOf!("merged", note("merged", { deletable: true }))).toEqual([
      "Complete tasks + delete branch",
      "Only complete tasks",
      "Open task",
    ]);
    expect(a.buttonsOf!("merged", note("merged"))).toEqual(["Complete tasks", "Open task"]);
  });

  it("Complete… runs the command with the key and the poll's source commit", async () => {
    const { a, d } = actions();
    await a.onButton!(
      "Complete…",
      "a/1",
      ["readyToMerge"],
      [note("readyToMerge", { sourceCommit: "abc" })],
    );
    expect(d.command).toHaveBeenCalledWith(
      "romeo-azdo.completePullRequest",
      { adoKind: "pullRequest", adoKey: "a/1" },
      "abc",
    );
  });

  it("Checkout checks out the PR", async () => {
    const { a, d } = actions();
    await a.onButton!("Checkout", "a/1", ["dueSoon"], [note("dueSoon")]);
    expect(d.checkout).toHaveBeenCalledWith("a/1");
  });

  it("reads the linked items only on the button press", () => {
    const { a, d } = actions();
    a.buttonsOf!("merged", note("merged", { deletable: true }));
    expect(d.linkedItemIds).not.toHaveBeenCalled();
  });

  it("completes only open tasks, to the first completed state, with the revision", async () => {
    const { a, d } = actions([
      { id: 1, type: "Chore", state: "Active", rev: 7 },
      { id: 2, type: "Chore", state: "Finished", rev: 3 },
      { id: 3, type: "Chore", state: "Dropped", rev: 3 },
      { id: 4, type: "Story", state: "Active", rev: 2 },
    ]);
    await a.onButton!("Only complete tasks", "a/1", ["merged"], [note("merged")]);
    expect(d.setState).toHaveBeenCalledTimes(1);
    expect(d.setState).toHaveBeenCalledWith(1, "Finished", 7);
    expect(d.deleteBranch).not.toHaveBeenCalled();
  });

  it("Complete tasks + delete branch also deletes the branch", async () => {
    const { a, d } = actions([{ id: 1, type: "Chore", state: "Active", rev: 7 }]);
    await a.onButton!("Complete tasks + delete branch", "a/1", ["merged"], [note("merged")]);
    expect(d.setState).toHaveBeenCalledWith(1, "Finished", 7);
    expect(d.deleteBranch).toHaveBeenCalledWith("a/1");
  });

  it("reports a failed write and goes on", async () => {
    const { a, d } = actions([
      { id: 1, type: "Chore", state: "Active", rev: 7 },
      { id: 5, type: "Chore", state: "Active", rev: 1 },
    ]);
    d.setState.mockRejectedValueOnce(new Error("revision changed"));
    await a.onButton!("Only complete tasks", "a/1", ["merged"], [note("merged")]);
    expect(d.setState).toHaveBeenCalledTimes(2);
    expect(d.message).toHaveBeenCalledWith(expect.stringContaining("#1: revision changed"));
  });

  it("Open task opens the first open task", async () => {
    const { a, d } = actions([
      { id: 2, type: "Chore", state: "Finished", rev: 3 },
      { id: 9, type: "Chore", state: "Active", rev: 1 },
    ]);
    await a.onButton!("Open task", "a/1", ["merged"], [note("merged")]);
    expect(d.openTask).toHaveBeenCalledWith(9);
  });
});

describe("PrNotifier digest (052 FR-008)", () => {
  it("shows one notification, then the picker opens the pick", async () => {
    const { notifier, shown, ui, open } = setup("Show");
    await notifier.digest([
      { label: "!1", prKey: "a/1" },
      { label: "!2", prKey: "a/2" },
    ]);
    expect(shown).toEqual([{ text: "2 reviews are waiting for you", buttons: ["Show"] }]);
    expect(ui.pick).toHaveBeenCalled();
    expect(open).toHaveBeenCalledWith("a/2");
  });

  it("shows nothing for no reviews", async () => {
    const { notifier, ui } = setup("Show");
    await notifier.digest([]);
    expect(ui.show).not.toHaveBeenCalled();
  });
});
