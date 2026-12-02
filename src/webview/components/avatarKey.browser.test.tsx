import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { COMMITTED, DONE, SCRUM_24, T } from "../../../design/data.ts";
import type { Axis, AxisDay } from "../../core/timeline/types.ts";
import { AvatarProvider, createAvatarStore } from "../avatars.tsx";
import { designCardOf } from "../myWork/prCardDesign.ts";
import { Marker } from "./Marker/Marker.tsx";
import { PullRequestCard } from "./PullRequestCard/PullRequestCard.tsx";
import { TaskRow } from "./TaskRow/TaskRow.tsx";
import { TimelineAxis } from "./TimelineAxis/TimelineAxis.tsx";
import { cardProps } from "./WorkItemCard/storyCards.ts";
import { WorkItemCard } from "./WorkItemCard/WorkItemCard.tsx";

// 016 US1: the components pass the person's key to Avatar, so the photo of that key replaces the initials.
const A = "data:image/png;base64,AAAA";
const B = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

async function draw(photos: Record<string, string>, el: React.ReactElement, me = "me-key") {
  const store = createAvatarStore(() => undefined);
  store.receive({ type: "avatars", full: true, me, photos });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(<AvatarProvider store={store}>{el}</AvatarProvider>));
  return host;
}
const srcs = (h: HTMLElement) => [...h.querySelectorAll("img")].map((i) => i.getAttribute("src"));

describe("components pass the key to Avatar", () => {
  it('TaskRow: the assignee\'s photo; none for "You"', async () => {
    const h = await draw(
      { k2: A, "me-key": B },
      <>
        <TaskRow id={1} title="t" type={T.Task} state={DONE} assignee="User 2" personKey="k2" />
        <TaskRow id={2} title="t" type={T.Task} state={DONE} assignee="You" />
      </>,
    );
    expect(srcs(h)).toEqual([A]);
  });

  it("WorkItemCard: its assignee", async () => {
    const h = await draw(
      { k2: A },
      <WorkItemCard
        {...cardProps(SCRUM_24, { assignee: { name: "User 2", person: "k2" } })}
        state={COMMITTED}
      />,
    );
    expect(srcs(h)).toEqual([A]);
  });

  it("Marker: the key of the person it names", async () => {
    const h = await draw({ k2: A }, <Marker kind="notAssigned" assignee="User 2" personKey="k2" />);
    expect(srcs(h)).toEqual([A]);
  });

  it("PullRequestCard: the author of a review", async () => {
    const h = await draw(
      { k2: A },
      <PullRequestCard
        linked={[]}
        statusLabel="s"
        tone="inFlight"
        card={{
          ...designCardOf({
            key: "r/1",
            id: 1,
            repoName: "r",
            title: "t",
            statusLabel: "s",
            tone: "inFlight",
            mine: false,
            required: true,
            author: "User 2",
            isDraft: false,
            completed: false,
          }),
          author: { name: "User 2", person: "k2" },
          reviewers: [],
        }}
      />,
    );
    expect(srcs(h)).toEqual([A]);
  });
});

const day = (date: string, off: AxisDay["off"]): AxisDay => ({
  date,
  label: date.slice(8),
  weekStart: false,
  today: false,
  before: false,
  after: false,
  gap: false,
  startMs: Date.parse(date),
  endMs: Date.parse(date) + 86_400_000,
  ...(off ? { off } : {}),
});

describe("TimelineAxis days off", () => {
  const axisOf = (days: AxisDay[]): Axis => ({
    days,
    brackets: [],
    before: 0,
    after: 0,
    weekends: false,
  });

  it("keys avatars by personKey: two people of one name show their own photos", async () => {
    const h = await draw(
      { k1: A, k2: B },
      <TimelineAxis
        axis={axisOf([
          day("2026-11-18", [
            { name: "Twin", you: false, personKey: "k1" },
            { name: "Twin", you: false, personKey: "k2" },
          ]),
        ])}
        off="team"
      />,
    );
    expect(srcs(h)).toEqual([A, B]);
  });

  it("two people of one name and no key both show (unique React keys)", async () => {
    const h = await draw(
      {},
      <TimelineAxis
        axis={axisOf([
          day("2026-11-18", [
            { name: "Twin", you: false },
            { name: "Twin", you: false },
          ]),
        ])}
        off="team"
      />,
    );
    expect(
      h.querySelectorAll("[data-off-day] [role=img][aria-label='Assigned to Twin']"),
    ).toHaveLength(2);
  });

  it('"You" off: the user\'s photo inside the amber ring; without one, the "Y"', async () => {
    const axis = axisOf([day("2026-11-18", [{ name: "You", you: true }])]);
    const withPhoto = await draw({ "me-key": A }, <TimelineAxis axis={axis} off="team" />);
    expect(srcs(withPhoto)).toEqual([A]);
    await act(async () => root?.unmount());
    withPhoto.remove();
    const without = await draw({}, <TimelineAxis axis={axis} off="team" />);
    expect(srcs(without)).toEqual([]);
    expect(without.textContent).toContain("Y");
  });
});
