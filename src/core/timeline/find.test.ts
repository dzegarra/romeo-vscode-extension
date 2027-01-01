import { describe, expect, it } from "vitest";
import { processModelOf } from "../../../test/support/processFixtures";
import { findRows, pathTo, sectionToken } from "./find";
import { NO_TEAM, type TimelineModel, type TimelineRow } from "./types";

// 042/FR-001, FR-018, FR-019 on the four system processes: the type and state names come from their fixtures.

const PROCESSES = ["basic", "agile", "scrum", "cmmi"] as const;

describe.each(PROCESSES)("find on the timeline (%s)", (slug) => {
  const types = processModelOf(slug).types;
  const ref = (id: number) => ({
    kind: "item" as const,
    id,
    type: { name: types[0]!.name, color: "#000000", icon: "" },
    state: { name: types[0]!.states[0]!.name, category: "InProgress" as const },
  });
  const row = (
    id: string,
    number: number,
    title: string,
    extra: Partial<TimelineRow> = {},
  ): TimelineRow => ({
    id,
    kind: "item",
    label: { ref: ref(number), title },
    spans: [],
    marks: [],
    expandable: false,
    ...extra,
  });
  const task = row("u3/t201", 201, "Añadir the export button", { kind: "task" });
  const pr: TimelineRow = {
    ...row("u3/p41", 0, "Write the rows", { kind: "pr" }),
    label: {
      ref: { kind: "pr", id: 41, prState: "active" },
      linkedRef: ref(305),
      title: "Write the rows",
      subtitle: "Serialise every column",
    },
  };
  const closed = row("u3/i130", 130, "[web] Report", {
    expandable: true,
    expanded: false,
    inside: [
      { id: task.id, label: task.label },
      { id: pr.id, label: pr.label },
    ],
  });
  const open = row("i124", 124, "Export the report", { expandable: true, expanded: true });
  open.children = [row("t125", 125, "Wire it", { kind: "task" })];
  open.label = { ...open.label, hover: { assignee: { name: "Ána Ruiz" } } };

  const section = (rows: TimelineRow[], id: "inProgress" | "done" = "inProgress") => ({
    id,
    title: "",
    folded: true,
    summary: "",
    rows,
  });
  const mine = [section([open])];
  const model: TimelineModel = {
    ...NO_TEAM,
    sections: mine,
    footer: { loading: "", asleep: [] },
    iterations: [],
    state: "ready",
    view: {} as TimelineModel["view"],
  };
  const team: TimelineModel = {
    ...model,
    scope: "team",
    personSections: [
      { id: "me", name: "Daniel", you: true, folded: false, summary: "", sections: mine },
      {
        id: "u3",
        name: "User Three",
        you: false,
        folded: true,
        summary: "",
        sections: [section([closed]), section([row("u3/i124", 124, "Export the report")], "done")],
      },
    ],
  };
  const hits = (m: TimelineModel, query: string) => [...(findRows(m, query)?.hits ?? [])];

  it("does not search under 2 characters", () => {
    expect(findRows(model, "e")).toBeUndefined();
  });

  it("matches by id, title and assignee, without capitals and accents", () => {
    expect(hits(model, "#124")).toEqual(["i124"]);
    expect(hits(model, "ana ru")).toEqual(["i124"]);
    expect(hits(model, "wire")).toEqual(["t125"]);
  });

  it("looks into closed items and folded people, and matches a pull request's Task", () => {
    expect(hits(team, "anadir")).toEqual(["u3/t201"]);
    expect(hits(team, "305")).toEqual(["u3/p41"]);
    expect(hits(team, "serialise")).toEqual(["u3/p41"]);
    expect(hits(team, "[web]")).toEqual(["u3/i130"]);
  });

  it("keeps lit the item and the section around a match", () => {
    const found = findRows(team, "anadir")!;
    expect([...found.lit].sort()).toEqual(
      ["u3/i130", "u3/t201", sectionToken("u3", "inProgress")].sort(),
    );
  });

  it("counts the same item under two people twice, in order from the top", () => {
    expect(findRows(team, "export the report")!.targets).toEqual([
      { token: "i124" },
      { token: "u3/i124" },
    ]);
  });

  it("matches a person's name on their items, in Whole team only", () => {
    expect(hits(team, "user three")).toEqual(["u3/i130", "u3/i124"]);
    expect(hits(model, "daniel")).toEqual([]);
  });

  it("searches the rows of the scope shown", () => {
    expect(hits(model, "report")).toEqual(["i124"]);
  });

  it("gives what must open for one row", () => {
    expect(pathTo(team, "u3/t201")).toEqual({
      person: "u3",
      section: "inProgress",
      parent: "u3/i130",
    });
    expect(pathTo(model, "t125")).toEqual({ section: "inProgress", parent: "i124" });
    expect(pathTo(model, "i124")).toEqual({ section: "inProgress" });
    expect(pathTo(model, "nope")).toBeUndefined();
  });
});
