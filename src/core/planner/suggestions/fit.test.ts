import { describe, expect, it } from "vitest";
import type { PlannerItem } from "../items";
import type { TeamSprint } from "../release";
import { findSuggestions, type FindInput } from "./find";

const sprints: TeamSprint[] = [1, 2, 3].map((n) => ({
  team: "Team",
  path: `P\\R\\S${String(n)}`,
  name: `S${String(n)}`,
  start: n * 10,
  end: n * 10 + 9,
}));
const item = (id: number, n: number, more: Partial<PlannerItem> = {}): PlannerItem => ({
  id,
  rev: 1,
  type: "t",
  title: `Item ${String(id)}`,
  state: "Open",
  level: "requirement",
  tone: "new",
  open: true,
  team: "Team",
  parentId: 1,
  iterationPath: `P\\R\\S${String(n)}`,
  from: n * 10,
  to: n * 10 + 10,
  outside: false,
  predecessorIds: [],
  successorIds: [],
  ...more,
});
const feature = (more: Partial<PlannerItem> = {}): PlannerItem => {
  const { parentId: _none, ...rest } = item(1, 1, { level: "card", ...more });
  return rest;
};
// Work must end by day 29, the last of S2: #3 in S3 ends after it.
const items = [feature(), item(2, 2), item(3, 3)];
const find = (more: Partial<FindInput> = {}, list = items) =>
  findSuggestions({ items: list, sprints, today: 10, workEndsBy: 29, ...more });
const change = (id: number, more: Partial<PlannerItem>) =>
  items.map((i) => (i.id === id ? { ...i, ...more } : i));

describe("Release fit (043/FR-009)", () => {
  it("gives a card per open Feature, listing what finishes after the day, with the split", () => {
    const [card, ...rest] = find();
    expect(rest).toEqual([]);
    expect(card).toMatchObject({
      key: "fit:1",
      kind: "fit",
      n: 1,
      targetIds: [1, 3],
      options: [],
      secondary: { type: "split", featureId: 1 },
      from: 30,
    });
    expect(card?.why).toContain("#3 in S3");
    expect(card?.why).not.toContain("#2 in");
  });

  it("offers only Dismiss, and says why, with nothing not started to split off", () => {
    const started = items.map((i) => (i.id === 1 ? i : { ...i, tone: "committed" as const }));
    const [card] = find({}, started);
    expect(card?.secondary).toBeUndefined();
    expect(card?.options).toEqual([]);
    expect(card?.why).toContain("Nothing is left to split off");
  });

  it("gives none with no day, or a day before today; one on the day itself", () => {
    expect(find({ workEndsBy: undefined })).toEqual([]);
    expect(find({ today: 30 })).toEqual([]);
    expect(find({ today: 29 })).toHaveLength(1);
    expect(find({ workEndsBy: 39 })).toEqual([]);
  });

  it("gives none for an undated or release-long sprint, finished work or a finished Feature", () => {
    expect(find({}, change(3, { from: undefined, to: undefined }))).toEqual([]);
    expect(find({}, change(3, { wholeRelease: true }))).toEqual([]);
    expect(find({}, change(3, { open: false, tone: "done" }))).toEqual([]);
    expect(find({}, change(3, { outside: true }))).toEqual([]);
    expect(find({}, change(1, { open: false }))).toEqual([]);
  });

  it("comes back for another sprint or day, not for another title", () => {
    const signature = (more: Partial<FindInput>, list = items) => find(more, list)[0]?.signature;
    const base = signature({});
    expect(signature({}, change(3, { title: "Renamed", rev: 2 }))).toBe(base);
    expect(signature({}, change(1, { title: "Renamed" }))).toBe(base);
    expect(signature({ workEndsBy: 28 })).not.toBe(base);
    expect(signature({}, change(3, { iterationPath: "P\\R\\S4", from: 40, to: 50 }))).not.toBe(
      base,
    );
  });
});
