import { describe, expect, it, vi } from "vitest";
import { PrNotifier, type PrNotification, type PrPickItem } from "./prNotifier";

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
    expect(b.onButton).toHaveBeenCalledWith("Checkout", "a/1", ["dueSoon"]);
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
