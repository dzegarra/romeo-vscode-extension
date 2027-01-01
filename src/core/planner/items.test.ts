import { describe, expect, it, vi } from "vitest";
import { processModelOf } from "../../../test/support/processFixtures";
import type { WorkItem } from "../myWork/model";
import { parseDay } from "./dates";
import {
  assigneeOf,
  effortOf,
  filterValueOf,
  placementOf,
  teamOfItem,
  toneOfCategory,
  toPlannerItem,
  type ItemContext,
  type OwnerTeam,
} from "./items";
import { buildLevels } from "./levels";
import { teamBacklogOf } from "../../../test/support/processFixtures";
import type { IterationNode, TeamSprint } from "./release";

const d = (iso: string): number => parseDay(iso) as number;
const team = (name: string, areas: [string, boolean][], field = "System.AreaPath"): OwnerTeam => ({
  name,
  field,
  areas: areas.map(([value, includeChildren]) => ({ value, includeChildren })),
});

describe("tone from state categories (FR-008)", () => {
  it("Proposed is new, InProgress committed, Resolved and Completed done", () => {
    expect(toneOfCategory("Proposed")).toBe("new");
    expect(toneOfCategory("InProgress")).toBe("committed");
    expect(toneOfCategory("Resolved")).toBe("done");
    expect(toneOfCategory("Completed")).toBe("done");
    expect(toneOfCategory("Unknown")).toBe("new");
  });
});

describe("effortOf (FR-007)", () => {
  it("reads the role's field; no field, a text or a negative value is not an estimate", () => {
    expect(effortOf({ F: 5 }, "F")).toBe(5);
    expect(effortOf({ F: 0 }, "F")).toBe(0);
    expect(effortOf({ F: 5 }, undefined)).toBeUndefined();
    expect(effortOf({ F: "5" }, "F")).toBeUndefined();
    expect(effortOf({ F: -1 }, "F")).toBeUndefined();
  });
});

describe("teamOfItem (API-TEAM-6, PLANNER-20)", () => {
  const teams = [
    team("Root", [["P", false]]),
    team("A", [["P\\A", true]]),
    team("AB", [["P\\A\\B", true]]),
    team("Squad", [["x", false]], "Custom.Squad"),
  ];
  it("equal value, or under it only with includeChildren", () => {
    expect(teamOfItem(teams, { "System.AreaPath": "P" })?.name).toBe("Root");
    expect(teamOfItem(teams, { "System.AreaPath": "P\\Other" })).toBeUndefined();
    expect(teamOfItem(teams, { "System.AreaPath": "P\\A\\C" })?.name).toBe("A");
  });
  it("the most specific value wins; the first team on a tie", () => {
    expect(teamOfItem(teams, { "System.AreaPath": "P\\A\\B\\Z" })?.name).toBe("AB");
    expect(
      teamOfItem([team("T1", [["P", true]]), team("T2", [["P", true]])], { "System.AreaPath": "P" })
        ?.name,
    ).toBe("T1");
  });
  it("reads each team's own field", () => {
    expect(teamOfItem(teams, { "Custom.Squad": "x" })?.name).toBe("Squad");
    expect(teamOfItem(teams, { "Custom.Squad": "y" })).toBeUndefined();
  });
});

describe("placementOf (plan Decisions: Placement)", () => {
  const node = (path: string, start?: string, end?: string): IterationNode => ({
    path,
    name: path,
    ...(start && end ? { start: d(start), end: d(end) } : {}),
    children: [],
  });
  const tree = [
    node("P", undefined, undefined),
    node("P\\R"),
    node("P\\R\\S1", "2026-01-05", "2026-01-16"),
    node("P\\R\\Other", "2026-01-19", "2026-01-30"),
    node("P\\R\\NoDates"),
  ];
  const sprints: TeamSprint[] = [
    { team: "A", path: "P\\R\\S0", name: "S0", start: d("2026-01-01"), end: d("2026-01-07") },
    { team: "A", path: "P\\R\\S1", name: "S1", start: d("2026-01-05"), end: d("2026-01-16") },
  ];
  const ctx = { release: { kind: "node", path: "P\\R" } as const, tree, sprints };
  it("the owner's sprint spans [start, end + 1), its start moved off an overlapping earlier sprint", () => {
    expect(placementOf("p\\r\\s1", "A", ctx)).toEqual({
      from: d("2026-01-08"),
      to: d("2026-01-17"),
      own: true,
    });
  });
  it("another team's sprint places it by the tree's dates, not own", () => {
    expect(placementOf("P\\R\\Other", "A", ctx)).toEqual({
      from: d("2026-01-19"),
      to: d("2026-01-31"),
      own: false,
    });
  });
  it("the release node itself, an undated or an unknown iteration have no days", () => {
    expect(placementOf("P\\R", "A", ctx)).toBeUndefined();
    expect(placementOf("P\\R\\NoDates", "A", ctx)).toBeUndefined();
    expect(placementOf("P\\Nowhere", "A", ctx)).toBeUndefined();
  });
});

describe("toPlannerItem on the four processes", () => {
  const item = (fields: Record<string, unknown>, id = 1): WorkItem => ({
    id,
    rev: 3,
    fields: { "System.Title": "t", "System.IterationPath": "P", ...fields },
  });
  const context = (slug: "basic" | "agile" | "scrum" | "cmmi"): ItemContext => {
    const backlog = teamBacklogOf(slug);
    return {
      process: processModelOf(slug),
      levels: buildLevels(backlog),
      teams: [team("T", [["P", true]])],
      ...(backlog.fieldRoles.effort ? { effortField: backlog.fieldRoles.effort } : {}),
      scope: new Set([1]),
      release: { kind: "node", path: "P" },
      tree: [],
      sprints: [],
    };
  };
  const requirementOf = (slug: "basic" | "agile" | "scrum" | "cmmi"): string =>
    buildLevels(teamBacklogOf(slug)).requirement?.types[0] ?? "";

  it.each(["basic", "agile", "scrum", "cmmi"] as const)(
    "%s: the requirement type is a requirement with its state's tone",
    (slug) => {
      const ctx = context(slug);
      const type = requirementOf(slug);
      const states = processModelOf(slug).types.find((t) => t.name === type)?.states ?? [];
      const proposed = states.find((s) => s.category === "Proposed");
      const done = states.find((s) => s.category === "Completed");
      const a = toPlannerItem(
        item({
          "System.WorkItemType": type,
          "System.State": proposed?.name,
          "System.AreaPath": "P",
        }),
        ctx,
      );
      expect(a).toMatchObject({ level: "requirement", tone: "new", open: true, team: "T" });
      const b = toPlannerItem(
        item({ "System.WorkItemType": type, "System.State": done?.name, "System.AreaPath": "P" }),
        ctx,
      );
      expect(b).toMatchObject({ tone: "done", open: false });
    },
  );

  it("the foreign-sprint flag is set only when no planner team has the dated iteration as a sprint", () => {
    const base = context("scrum");
    const node = (path: string, start: number, end: number): IterationNode => ({
      path,
      name: path,
      start,
      end,
      children: [],
    });
    const ctx: ItemContext = {
      ...base,
      tree: [
        node("P\\Mine", d("2026-01-05"), d("2026-01-16")),
        node("P\\Nobody", d("2026-01-19"), d("2026-01-30")),
      ],
      sprints: [
        { team: "Z", path: "P\\Mine", name: "Mine", start: d("2026-01-05"), end: d("2026-01-16") },
      ],
    };
    const type = requirementOf("scrum");
    const states = processModelOf("scrum").types.find((t) => t.name === type)?.states ?? [];
    const fields = (iteration: string) => ({
      "System.WorkItemType": type,
      "System.State": states.find((s) => s.category === "Proposed")?.name,
      "System.AreaPath": "P",
      "System.IterationPath": iteration,
    });
    expect(toPlannerItem(item(fields("P\\Mine")), ctx)?.foreignSprint).toBeUndefined();
    expect(toPlannerItem(item(fields("P\\Nobody")), ctx)?.foreignSprint).toBe(true);
  });

  it("carries the assignee: the identity key the capacity reads use, the name and the sign-in name (035)", () => {
    const ctx = context("scrum");
    const fields = (assigned: unknown) => ({
      "System.WorkItemType": requirementOf("scrum"),
      "System.State": processModelOf("scrum").types.find((x) => x.name === requirementOf("scrum"))
        ?.states[0]?.name,
      "System.AssignedTo": assigned,
    });
    expect(
      toPlannerItem(item(fields({ id: "AB-1", uniqueName: "a@x.org", displayName: "Ann" })), ctx)
        ?.assignee,
    ).toEqual({ key: "ab-1", name: "Ann", signIn: "a@x.org" });
    expect(toPlannerItem(item(fields({ uniqueName: "A@x.org" })), ctx)?.assignee).toEqual({
      key: "a@x.org",
      name: "a@x.org",
      signIn: "A@x.org",
    });
    // The photo key is the graph descriptor, never the identity id (016).
    const _links = { avatar: { href: "https://x.test/_apis/GraphProfile/MemberAvatars/aad.Ann" } };
    expect(toPlannerItem(item(fields({ id: "AB-1", _links })), ctx)?.assignee?.photo).toBe(
      "aad.Ann",
    );
    expect(toPlannerItem(item(fields(undefined)), ctx)?.assignee).toBeUndefined();
  });

  it("drops a Removed item and a type that is on no planner level", () => {
    const ctx = context("scrum");
    const states = processModelOf("scrum").types.find((t) => t.name === requirementOf("scrum"));
    const removed = states?.states.find((s) => s.category === "Removed");
    expect(
      toPlannerItem(
        item({ "System.WorkItemType": requirementOf("scrum"), "System.State": removed?.name }),
        ctx,
      ),
    ).toBeUndefined();
    expect(
      toPlannerItem(item({ "System.WorkItemType": "Nope", "System.State": "x" }), ctx),
    ).toBeUndefined();
  });

  it("scrum: a bug is a level of its own; basic: the Issue is the requirement itself", () => {
    const bugType = processModelOf("scrum").bugTypes[0] ?? "";
    const bug = toPlannerItem(
      item({
        "System.WorkItemType": bugType,
        "System.State": processModelOf("scrum").types.find((t) => t.name === bugType)?.states[0]
          ?.name,
      }),
      context("scrum"),
    );
    expect(bug?.level).toBe("bug");
    const issue = requirementOf("basic");
    expect(processModelOf("basic").bugTypes).toContain(issue);
    const basic = toPlannerItem(
      item({
        "System.WorkItemType": issue,
        "System.State": processModelOf("basic").types.find((t) => t.name === issue)?.states[0]
          ?.name,
      }),
      context("basic"),
    );
    expect(basic?.level).toBe("requirement");
  });

  it("agile: bugs are not cards (they behave as tasks)", () => {
    const bugType = processModelOf("agile").bugTypes[0] ?? "";
    expect(
      toPlannerItem(
        item({ "System.WorkItemType": bugType, "System.State": "x" }),
        context("agile"),
      ),
    ).toBeUndefined();
  });
});

describe("placementOf on the release iteration of a release-long team (060 FR-002)", () => {
  const release = { kind: "node", path: "P\\R" } as const;
  const sprint = (name: string, path: string, start: string, end: string): TeamSprint => ({
    team: name,
    path,
    name: path,
    start: d(start),
    end: d(end),
  });
  const sprints = [
    // An old sprint of another release that overlaps does not shorten it.
    sprint("K", "P\\Old", "2025-12-01", "2026-01-09"),
    sprint("K", "P\\R", "2026-01-05", "2026-03-27"),
    sprint("A", "P\\R", "2026-01-05", "2026-03-27"),
    sprint("A", "P\\R\\S1", "2026-01-05", "2026-01-16"),
  ];
  const ctx = { release, tree: [], sprints };

  it("places the owner's items on the untrimmed dates, marked", () => {
    expect(placementOf("p\\r", "K", ctx)).toEqual({
      from: d("2026-01-05"),
      to: d("2026-03-28"),
      own: true,
      wholeRelease: true,
    });
  });

  it("another team's items and unowned items stay in No sprint", () => {
    expect(placementOf("P\\R", "A", ctx)).toBeUndefined();
    expect(placementOf("P\\R", undefined, ctx)).toBeUndefined();
  });
});

describe("filterValueOf (062 plan Data)", () => {
  it("reads a person by the shape, yes/no as text", () => {
    expect(
      filterValueOf({ id: "U1", uniqueName: "a@x.test", displayName: "Ana" }, "values"),
    ).toEqual({ key: assigneeOf({ id: "U1" })!.key, name: "Ana", signIn: "a@x.test" });
    expect(filterValueOf(false, "values")).toBe("No");
    expect(filterValueOf(3, "number")).toBe(3);
    expect(filterValueOf("", "values")).toBeUndefined();
    expect(filterValueOf(undefined, "date")).toBeUndefined();
  });

  it.each(["UTC", "Europe/Warsaw", "America/Lima", "Pacific/Auckland"])(
    "%s: a date is the user's local day; midnight UTC keeps its UTC day",
    (zone) => {
      vi.stubEnv("TZ", zone);
      const day = d("2026-03-24");
      const local = (h: number, m: number) => new Date(2026, 2, 24, h, m).toISOString();
      expect(filterValueOf(local(23, 30), "date")).toBe(day);
      // East of Greenwich this is stored on the 23rd.
      expect(filterValueOf(local(0, 0), "date")).toBe(day);
      expect(filterValueOf("2026-03-24T00:00:00Z", "date")).toBe(day);
      vi.unstubAllEnvs();
    },
  );
});
