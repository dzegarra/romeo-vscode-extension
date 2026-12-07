import { describe, expect, it } from "vitest";
import type { BacklogLevel, LevelKind, TeamBacklogModel } from "../process/model";
import {
  buildLevels,
  levelNames,
  nearestAncestor,
  plannerLevelOfType,
  type ParentLinked,
} from "./levels";

const lv = (
  id: string,
  name: string,
  rank: number,
  kind: LevelKind,
  types: string[],
  hidden = false,
): BacklogLevel => ({ id, name, rank, kind, types, hidden });

const team = (
  levels: BacklogLevel[],
  bugPlacement: TeamBacklogModel["bugPlacement"],
  bugTypes: string[],
): TeamBacklogModel => ({ levels, bugPlacement, bugTypes, fieldRoles: {}, otherTypes: [] });

const epics = lv("Microsoft.EpicCategory", "Epics", 3, "portfolio", ["Epic"]);
const features = lv("Microsoft.FeatureCategory", "Features", 2, "portfolio", ["Feature"]);
const task = (types: string[]) => lv("Microsoft.TaskCategory", "Tasks", 0, "task", types);

const basic = team(
  [
    epics,
    lv("Microsoft.RequirementCategory", "Issues", 1, "requirement", ["Issue"]),
    task(["Task"]),
  ],
  "requirements",
  ["Issue"],
);
const agile = team(
  [
    { ...epics, hidden: true },
    features,
    lv("Microsoft.RequirementCategory", "Stories", 1, "requirement", ["User Story"]),
    task(["Task", "Bug"]),
  ],
  "tasks",
  ["Bug"],
);
const scrum = team(
  [
    epics,
    features,
    lv("Microsoft.RequirementCategory", "Backlog items", 1, "requirement", [
      "Product Backlog Item",
      "Bug",
    ]),
    task(["Task"]),
  ],
  "requirements",
  ["Bug"],
);
const cmmi = team(
  [
    epics,
    features,
    lv("Microsoft.RequirementCategory", "Requirements", 1, "requirement", ["Requirement"]),
    task(["Task", "Bug"]),
  ],
  "tasks",
  ["Bug"],
);
const initiatives = lv("Custom.0a1b2c", "Initiatives", 4, "portfolio", ["Initiative"]);
const custom = team([initiatives, ...agile.levels], "tasks", ["Bug"]);

describe("buildLevels (032/FR-006)", () => {
  it("keeps the requirement level's default type, not its first one", () => {
    const req: BacklogLevel = {
      ...lv("Microsoft.RequirementCategory", "Backlog items", 1, "requirement", [
        "Impediment",
        "Product Backlog Item",
        "Bug",
      ]),
      defaultType: "Product Backlog Item",
    };
    const l = buildLevels(team([features, req, task(["Task"])], "tasks", ["Bug"]));
    expect(l.requirement?.types).toEqual(["Impediment", "Product Backlog Item"]);
    expect(l.requirement?.defaultType).toBe("Product Backlog Item");
  });

  it("Basic: Epics are the card level, no group level, Issues are the requirement", () => {
    const l = buildLevels(basic);
    expect(l.card?.name).toBe("Epics");
    expect(l.group).toBeUndefined();
    expect(l.requirement?.types).toEqual(["Issue"]);
  });

  it("the task backlog level holds the Task types", () => {
    expect(buildLevels(basic).task?.types).toEqual(["Task"]);
    expect(buildLevels(team([epics], "off", [])).task).toBeUndefined();
  });

  it("Agile: Features in Epics; hidden Epics (backlogVisibilities) still count", () => {
    const l = buildLevels(agile);
    expect(l.card?.name).toBe("Features");
    expect(l.group?.name).toBe("Epics");
    expect(levelNames(l)).toEqual({ requirement: "Stories", card: "Features", group: "Epics" });
  });

  it("bugs are cards only when they behave as requirements", () => {
    expect(buildLevels(scrum).requirement?.types).toEqual(["Product Backlog Item", "Bug"]);
    expect(buildLevels(cmmi).requirement?.types).toEqual(["Requirement"]);
    expect(buildLevels(agile).requirement?.types).toEqual(["User Story"]);
    // a bug listed on a requirement level the team does not treat as requirements
    const odd = team(scrum.levels, "off", ["Bug"]);
    expect(buildLevels(odd).requirement?.types).toEqual(["Product Backlog Item"]);
  });

  it("custom level: the lowest portfolio level is the card level, the one above the group", () => {
    const l = buildLevels(custom);
    expect(l.portfolio.map((p) => p.id)).toEqual([
      "Custom.0a1b2c",
      "Microsoft.EpicCategory",
      "Microsoft.FeatureCategory",
    ]);
    expect(l.card?.id).toBe("Microsoft.FeatureCategory");
    expect(l.group?.id).toBe("Microsoft.EpicCategory");
    expect(l.groupChoices("Microsoft.FeatureCategory")).toEqual([
      "Custom.0a1b2c",
      "Microsoft.EpicCategory",
    ]);
  });

  it("the chosen pair wins; groupId null means no group; bad choices fall back", () => {
    const pair = buildLevels(custom, {
      cardId: "Microsoft.EpicCategory",
      groupId: "Custom.0a1b2c",
    });
    expect([pair.card?.name, pair.group?.name]).toEqual(["Epics", "Initiatives"]);
    expect(buildLevels(custom, { cardId: "Microsoft.EpicCategory", groupId: null }).group).toBe(
      undefined,
    );
    // a group that is not above the card
    const bad = buildLevels(custom, {
      cardId: "Microsoft.EpicCategory",
      groupId: "Microsoft.FeatureCategory",
    });
    expect(bad.group).toBeUndefined();
    // an unknown card level
    expect(buildLevels(custom, { cardId: "Custom.gone", groupId: null }).card?.name).toBe(
      "Features",
    );
  });

  it("a level with no type is not a level", () => {
    const l = buildLevels(
      team([lv("Custom.x", "Empty", 5, "portfolio", []), ...basic.levels], "off", []),
    );
    expect(l.portfolio.map((p) => p.name)).toEqual(["Epics"]);
  });

  it("maps types to levels by the table, not by name", () => {
    const l = buildLevels(custom);
    expect(plannerLevelOfType(l, "feature")).toBe("card");
    expect(plannerLevelOfType(l, "Epic")).toBe("group");
    expect(plannerLevelOfType(l, "User Story")).toBe("requirement");
    expect(plannerLevelOfType(l, "Initiative")).toBeUndefined();
    expect(plannerLevelOfType(l, "Task")).toBeUndefined();
  });
});

describe("nearestAncestor", () => {
  type It = ParentLinked & { id: number };
  const items = new Map<number, It>([
    [1, { id: 1, type: "Initiative" }],
    [2, { id: 2, type: "Epic", parentId: 1 }],
    [3, { id: 3, type: "Feature", parentId: 2 }],
    [4, { id: 4, type: "User Story", parentId: 3 }],
    [5, { id: 5, type: "User Story", parentId: 9 }],
    [6, { id: 6, type: "Feature", parentId: 7 }],
    [7, { id: 7, type: "Feature", parentId: 6 }],
  ]);
  const get = (id: number) => items.get(id);
  const l = buildLevels(custom, {
    cardId: "Microsoft.FeatureCategory",
    groupId: "Microsoft.EpicCategory",
  });

  it("walks up the parent links, skipping levels in between", () => {
    expect(nearestAncestor(items.get(4)!, l.card, get)?.id).toBe(3);
    expect(nearestAncestor(items.get(4)!, l.group, get)?.id).toBe(2);
    expect(nearestAncestor(items.get(3)!, l.card, get)).toBeUndefined();
  });

  it("stops at a missing parent or a loop, and with no level", () => {
    expect(nearestAncestor(items.get(5)!, l.card, get)).toBeUndefined();
    expect(nearestAncestor({ type: "Task", parentId: 6 }, l.group, get)).toBeUndefined();
    expect(nearestAncestor(items.get(4)!, undefined, get)).toBeUndefined();
  });
});
