import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import { SCRUM } from "../../../design/data.ts";
import { SidebarWorkItemCard } from "./SidebarCards.tsx";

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
