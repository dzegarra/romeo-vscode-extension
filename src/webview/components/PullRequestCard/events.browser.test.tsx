import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../tokens.css";
import { SCRUM_PRS } from "../../../../design/data.ts";
import { designPropsOf } from "../../myWork/prCardDesign.ts";
import type { EventNote } from "../../protocol.ts";
import { PullRequestCard } from "./PullRequestCard.tsx";

// 052: the notes box, its dismiss control and the compact dot.
let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});

const [mine] = SCRUM_PRS.mine;
async function draw(extra: Partial<Parameters<typeof PullRequestCard>[0]>) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <ul style={{ width: 300, listStyle: "none", padding: 0 }}>
        <PullRequestCard {...designPropsOf(mine!)} linked={[]} {...extra} />
      </ul>,
    ),
  );
  return host;
}
const notes: EventNote[] = [
  { kind: "newComments", count: 3, authors: ["User 2", "User 4"] },
  { kind: "waitingForReviewers" },
];

describe("PR card events (052)", () => {
  it("draws the notes in a box and the waiting state outside it; dismiss calls back", async () => {
    const onDismissEvents = vi.fn();
    const h = await draw({ events: { notes: [...notes], dismissible: true }, onDismissEvents });
    const box = h.querySelector("[data-events]")!;
    expect(box.textContent).toContain("3 new comments from 2 people");
    expect(box.textContent).not.toContain("Waiting for reviewers");
    expect(h.textContent).toContain("Waiting for reviewers");
    await act(async () => h.querySelector<HTMLElement>("[data-dismiss-events] button")!.click());
    expect(onDismissEvents).toHaveBeenCalledTimes(1);
  });

  it("has no dismiss control when it is not dismissible", async () => {
    const h = await draw({ events: { notes: [...notes], dismissible: false } });
    expect(h.querySelector("[data-events]")).not.toBeNull();
    expect(h.querySelector("[data-dismiss-events]")).toBeNull();
  });

  it("compact: a dot with the notes in its tooltip; waiting for reviewers alone has none", async () => {
    let h = await draw({ events: { notes: [...notes], dismissible: true }, density: "compact" });
    const dot = h.querySelector<HTMLElement>("[data-event-dot]")!;
    expect(dot.getAttribute("data-event-dot")).toBe("new");
    expect(dot.title).toContain("3 new comments from 2 people.");
    await act(async () => root!.unmount());
    host!.remove();
    h = await draw({
      events: { notes: [{ kind: "waitingForReviewers" }], dismissible: true },
      density: "compact",
    });
    expect(h.querySelector("[data-event-dot]")).toBeNull();
  });
});
