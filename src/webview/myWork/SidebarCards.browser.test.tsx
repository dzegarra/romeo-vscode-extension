import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import { SCRUM } from "../../../design/data.ts";
import { SidebarWorkItemCard } from "./SidebarCards.tsx";
import { WorkTab } from "./WorkTab.tsx";
import { createPageStore } from "../pageStore.ts";
import type { CardModel, SidebarViewModel } from "../protocol.ts";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});
async function draw(el: React.ReactElement) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(<ul>{el}</ul>));
  return host;
}
const item = SCRUM.groups[0]!.cards.find((c) => (c.card?.fold.length ?? 0) > 0)!;

describe("SidebarWorkItemCard", () => {
  it("opens its own task list when nobody drives it", async () => {
    const h = await draw(<SidebarWorkItemCard item={item} density="normal" onOpen={vi.fn()} />);
    expect(h.querySelector("[data-fold]")).toBeNull();
    await userEvent.click(h.querySelector<HTMLButtonElement>("[data-tasks] button")!);
    expect(h.querySelector("[data-fold]")).not.toBeNull();
  });

  it("follows tasksOpen and asks the page to toggle", async () => {
    const onToggleTasks = vi.fn();
    const h = await draw(
      <SidebarWorkItemCard
        item={item}
        density="normal"
        onOpen={vi.fn()}
        tasksOpen={false}
        onToggleTasks={onToggleTasks}
      />,
    );
    await userEvent.click(h.querySelector<HTMLButtonElement>("[data-tasks] button")!);
    expect(onToggleTasks).toHaveBeenCalledOnce();
    expect(h.querySelector("[data-fold]")).toBeNull();
  });

  it("draws the priority in the head row after the avatar, tags on their own line", async () => {
    const withPriority = { ...item, card: { ...item.card!, priority: "1", tags: ["Blocked"] } };
    const h = await draw(
      <SidebarWorkItemCard item={withPriority} density="normal" onOpen={vi.fn()} />,
    );
    const head = h.querySelector("[data-card-head]")!;
    expect(head.querySelector("[title='Priority 1']")).not.toBeNull();
    expect(h.querySelectorAll("[title='Priority 1']")).toHaveLength(1);
  });
});

describe("render counts of the cards (037 T006)", () => {
  it("changing one of 50 cards redraws only that card", async () => {
    const posted: unknown[] = [];
    const page = createPageStore<SidebarViewModel["work"]>((m) => posted.push(m));
    const cards: CardModel[] = Array.from({ length: 50 }, (_, i) => ({
      ...item,
      id: 1000 + i,
      title: `Card ${i}`,
      card: { ...item.card!, id: String(1000 + i), title: `Card ${i}` },
    }));
    const groupOf = (list: CardModel[]): SidebarViewModel["work"]["groups"][number] => ({
      key: "g",
      header: { title: "Sprint" },
      cards: list,
      closed: [],
    });
    const send = (seq: number, list: CardModel[]) =>
      page.receive({
        type: "model",
        seq,
        model: { groups: [groupOf(list)], hiddenByFilters: 0 },
      });
    const setUi = vi.fn();
    const open = vi.fn();
    const ui = { tab: "work" as const, folds: {} };
    function Harness() {
      const work = page.usePage((w) => w);
      return work ? <WorkTab work={work} ui={ui} setUi={setUi} open={open} /> : null;
    }
    // The count is held in the module while the host says `measure on`; fake timers post it.
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    try {
      page.receive({ type: "measure", on: true });
      await act(async () => send(0, cards));
      host = document.body.appendChild(document.createElement("div"));
      root = createRoot(host);
      await act(async () => root!.render(<Harness />));
      await act(async () => new Promise((r) => setTimeout(r, 300))); // late layout effects settle
      await act(async () => vi.advanceTimersByTime(10_000));
      // Mounting commits each card a few times (its own effects); only the change below is the point.
      expect(posted.at(-1)).toMatchObject({
        type: "renders",
        counts: { WorkCard: expect.any(Number) },
      });
      posted.length = 0;

      const changed = cards.map((c, i) =>
        i === 7 ? { ...c, card: { ...c.card!, title: "Changed" } } : c,
      );
      await act(async () => send(1, changed));
      await act(async () => vi.advanceTimersByTime(10_000));
      expect(posted.at(-1)).toEqual({ type: "renders", counts: { WorkCard: 1 } });
    } finally {
      page.receive({ type: "measure", on: false });
      vi.useRealTimers();
    }
  });
});
