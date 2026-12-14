import { describe, expect, it } from "vitest";
import { parseDay } from "./dates";
import { layoutTeams } from "./layout";
import { buildPlannerModel, toLayoutLanes } from "./model";
import { RELEASE_NODE, UX_TEAM, plannerFixture, releaseNodeFixture } from "./plannerFixture";
import { buildCadences } from "./cadences";
import { dropTarget } from "./drop";
import { sprintsInRelease } from "./release";
import type { Release } from "./release";

const d = (iso: string): number => parseDay(iso) as number;
const root = (path: string): Release => ({ kind: "node", path });
const model = (slug: "basic" | "agile" | "scrum" | "cmmi", path: string) =>
  buildPlannerModel(plannerFixture(slug, root(path)));
const laneOf = (m: ReturnType<typeof model>, team: string) => {
  const lane = m.lanes.find((l) => l.team === team);
  if (!lane) throw new Error(`no lane ${team}`);
  return lane;
};
const cardsOf = (m: ReturnType<typeof model>, team: string) =>
  laneOf(m, team).groups.flatMap((g) => g.cards);

describe("scrum (PBIs and Bugs on the requirement level, Features in Epics)", () => {
  const m = model("scrum", "My Scrum project");
  it("names the levels from the backlog configuration", () => {
    expect(m.levelNames).toEqual({
      requirement: "Backlog items",
      card: "Features",
      group: "Epics",
    });
    expect(m.unowned).toEqual([]);
  });
  it("places an item by the days of its sprint [start, finish + 1) and sums the card's span", () => {
    const pbi = m.items.find((i) => i.id === 211);
    expect(pbi).toMatchObject({
      level: "requirement",
      tone: "committed",
      effort: 3,
      team: "My Scrum project Team",
    });
    expect([pbi?.from, pbi?.to]).toEqual([d("2026-11-25"), d("2026-12-09")]);
    const card = cardsOf(m, "My Scrum project Team").find((c) => c.id === 271);
    expect([card?.from, card?.to]).toEqual([d("2026-11-25"), d("2026-12-09")]);
  });
  it("tone is the least advanced of the open items; a card with only done items is done", () => {
    const cards = cardsOf(m, "My Scrum project Team");
    expect(cards.find((c) => c.id === 271)).toMatchObject({ tone: "new", done: false });
    expect(cards.find((c) => c.id === 272)).toMatchObject({ tone: "done", done: true });
  });
  it("a card whose Epic is not loaded goes under 'No Epics' at the end of the lane; items with no Feature under 'No Features'", () => {
    const groups = laneOf(m, "My Scrum project Team").groups;
    expect(groups.map((g) => g.id)).toEqual([22, 0]);
    expect(groups[1]).toMatchObject({ title: "No Epics", placeholder: "none" });
    const none = groups[1]?.cards.at(-1);
    expect(none).toMatchObject({ title: "No Features", placeholder: "none" });
    expect(none?.id).toBeLessThan(0);
    expect(none?.items.map((i) => i.id)).toContain(28);
  });
  it("an item with no iteration is on the No sprint line; counts and effort per lane", () => {
    expect(m.items.find((i) => i.id === 60)?.from).toBeUndefined();
    const lane = laneOf(m, "My Scrum project Team");
    expect(lane.summary).toMatchObject({
      noSprint: 1,
      openBugs: 2,
      effortLeft: 11,
      doneEffort: 8,
      totalEffort: 19,
    });
    expect(lane.sprints).toHaveLength(5);
  });
  it("a Bug is a bug level and counts apart from the requirements", () => {
    expect(m.items.find((i) => i.id === 32)?.level).toBe("bug");
    expect(m.stats).toMatchObject({ requirements: 15, bugs: 3 });
  });
  it("the team of an item comes from its team field values with includeChildren", () => {
    expect(m.items.find((i) => i.id === 46)?.team).toBe("Team B");
    expect(m.items.find((i) => i.id === 28)?.team).toBe("My Scrum project Team");
  });
  it("a sprint of another planner team places the item by its dates, with no sprint badge", () => {
    const bug = m.items.find((i) => i.id === 48);
    expect([bug?.from, bug?.to]).toEqual([d("2026-11-11"), d("2026-11-25")]);
    expect(bug?.badges).toEqual([]);
    expect(m.items.find((i) => i.id === 46)?.badges).toEqual([]);
  });
});

describe("scrum, Team C on 3-week sprints", () => {
  const input = plannerFixture("scrum", root("My Scrum project\\Release 1"));
  const m = buildPlannerModel({ ...input, scopeIds: [353] });
  it("its PBI spans the days of its sprint, weekends included", () => {
    const item = m.items.find((i) => i.id === 353);
    expect(item?.team).toBe("Team C");
    expect([item?.from, item?.to]).toEqual([d("2026-12-07"), d("2026-12-26")]);
    expect(item?.to).toBe((item?.from ?? 0) + 19);
    expect(item?.badges).toEqual([]);
  });
  it("lands in Team C's lane; the lane has its four sprints and runs the card in the second", () => {
    const lane = laneOf(m, "Team C");
    expect(lane.sprints.map((s) => s.name)).toEqual([
      "C Sprint 1",
      "C Sprint 2",
      "C Sprint 3",
      "C Sprint 4",
    ]);
    const [pill] = toLayoutLanes(m).find((l) => l.team === "Team C")?.running ?? [];
    expect(pill).toEqual({ from: d("2026-12-07"), to: d("2026-12-26"), count: 1 });
  });
  it("the other lanes stay empty", () => {
    expect(cardsOf(m, "Team B")).toEqual([]);
  });
});

describe("other processes", () => {
  it("agile: no bug cards, Stories in Features in Epics, effort from the Effort role", () => {
    const m = model("agile", "My Agile Project");
    expect(m.stats.bugs).toBe(0);
    expect(m.items.some((i) => i.type === "Bug" || i.level === "bug")).toBe(false);
    expect(m.items.find((i) => i.id === 96)).toMatchObject({ effort: 21 });
  });
  it("basic: the Epic is the card level, no group level, the Issue is the requirement", () => {
    const m = model("basic", "My basic project");
    expect(m.levelNames).toEqual({ requirement: "Issues", card: "Epics" });
    expect(m.stats.bugs).toBe(0);
    const groups = laneOf(m, "My basic project Team").groups;
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ id: 0, title: "", placeholder: "implicit" });
    expect(groups[0]?.cards.map((c) => c.id)).toEqual([1, 257, 258, expect.any(Number)]);
    expect(groups[0]?.cards.at(-1)).toMatchObject({ title: "No Epics" });
  });
  it("cmmi: Requirements; the tone follows the state category, not the name", () => {
    const m = model("cmmi", "My CMMI project");
    expect(m.items.find((i) => i.id === 146)?.tone).toBe("done");
    expect(m.items.find((i) => i.id === 149)).toMatchObject({ tone: "committed", open: true });
  });
  it("a team with no sprints in the release has a lane with none", () => {
    const m = model("agile", "My Agile Project");
    expect(laneOf(m, "Team E").sprints).toEqual([]);
  });
});

describe("toLayoutLanes", () => {
  it("feeds layoutTeams: every item is placed in its card's box", () => {
    const m = model("scrum", "My Scrum project");
    const lanes = toLayoutLanes(m);
    expect(lanes.map((l) => l.team)).toEqual(m.lanes.map((l) => l.team));
    const range = m.range;
    expect(range).toBeDefined();
    const out = layoutTeams({
      lanes,
      releaseStart: range?.start ?? 0,
      releaseEnd: (range?.end ?? 0) + 1,
      pxPerWeek: 80,
      open: new Set(lanes.flatMap((l) => l.groups.flatMap((g) => g.cards.map((c) => c.id)))),
      unfolded: new Set(),
      groupsOpen: new Set(lanes.flatMap((l) => l.groups.map((g) => g.id))),
      foldedLanes: new Set(),
      density: "compact",
      show: { done: true, doneFeatures: true, emptyFeatures: true, bugs: true },
    });
    const placed = new Set(out.items.map((i) => i.item.id));
    const withDays = m.items.filter(
      (i) => (i.level === "requirement" || i.level === "bug") && i.from !== undefined,
    );
    expect(withDays.length).toBeGreaterThan(5);
    for (const i of withDays) expect(placed.has(i.id)).toBe(true);
  });
});

describe("unique sprint labels (046/FR-004)", () => {
  const input = plannerFixture("scrum", root("My Scrum project\\Release 1"));
  const [a, b] = input.teams;
  const twin = (team: string, release: string) => ({
    team,
    path: `My Scrum project\\Release 1\\${release}\\Sprint 6`,
    name: "Sprint 6",
    start: d("2027-01-04"),
    end: d("2027-01-15"),
  });
  it("two teams on same-named sprints of different paths get path-based labels", () => {
    if (!a || !b) throw new Error("fixture needs two teams");
    const m = buildPlannerModel({
      ...input,
      teams: [
        { ...a, sprints: [...a.sprints, twin(a.name, "R1")] },
        { ...b, sprints: [...b.sprints, twin(b.name, "R2")] },
      ],
    });
    const label = (team: string) =>
      m.lanes.find((l) => l.team === team)?.sprints.find((s) => s.name === "Sprint 6")?.label;
    expect(label(a.name)).toBe("R1 / Sprint 6");
    expect(label(b.name)).toBe("R2 / Sprint 6");
  });
  it("keeps the plain name with no collision", () => {
    const m = model("scrum", "My Scrum project");
    const lane = m.lanes[0];
    expect(lane?.sprints.every((s) => s.label === s.name)).toBe(true);
  });
});

const pbi = (id: number, area: string, iteration: string, extra: Record<string, unknown> = {}) => ({
  id,
  rev: 1,
  fields: {
    "System.Title": `PBI ${id}`,
    "System.WorkItemType": "Product Backlog Item",
    "System.State": "New",
    "System.AreaPath": `My Scrum project\\${area}`,
    "System.IterationPath": iteration,
    ...extra,
  },
});

describe("a team that selected the release node (050)", () => {
  const input = releaseNodeFixture();
  const withItems = buildPlannerModel({
    ...input,
    items: [pbi(9001, "UX", RELEASE_NODE), pbi(9002, "Team B", RELEASE_NODE)],
    scopeIds: [9001, 9002],
  });
  const range = { start: d("2026-11-09"), end: d("2027-02-05") };
  it("places the UX item on the node's sprint; another team's item on it stays in no sprint", () => {
    const ux = withItems.items.find((i) => i.id === 9001);
    expect([ux?.from, ux?.to]).toEqual([range.start, range.end + 1]);
    expect(ux?.badges).toEqual([]);
    const other = withItems.items.find((i) => i.id === 9002);
    expect(other?.from).toBeUndefined();
    expect(withItems.stats.noSprint).toBe(1);
  });
  it("the UX lane has one sprint, the node's", () => {
    const lane = laneOf(withItems, UX_TEAM);
    expect(lane.sprints.map((s) => s.name)).toEqual(["Release 1"]);
  });
  it("a cadence row of one sprint for the UX team", () => {
    const sprints = input.teams.flatMap((t) => sprintsInRelease(input.release, t.sprints));
    const row = buildCadences(sprints, [UX_TEAM], range.end).find((c) => c.teams.includes(UX_TEAM));
    expect(row?.sprints.filter((s) => !s.projected || s.members.length > 0)).toHaveLength(1);
    expect(row?.sprints[0]?.members.map((m) => m.path)).toEqual([RELEASE_NODE]);
  });
  it("a drop on the UX lane lands in the node's sprint", () => {
    const sprints = input.teams.flatMap((t) => sprintsInRelease(input.release, t.sprints));
    const r = dropTarget({
      lane: UX_TEAM,
      sprints,
      day: d("2026-12-01"),
      item: { lane: UX_TEAM, iterationPath: "My Scrum project\\Release 1\\C Sprint 1" },
    });
    expect(r.refused).toBeUndefined();
    expect(r.sprint?.path).toBe(RELEASE_NODE);
  });
});
