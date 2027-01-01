import { describe, expect, it } from "vitest";
import { processModelOf, teamBacklogOf } from "../../../test/support/processFixtures";
import type { Filter } from "../find/filters";
import {
  findExamples,
  findProperties,
  findRows,
  findTypes,
  findValues,
  pathTo,
  sectionToken,
  typesByLevel,
} from "./find";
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
  const search = (m: TimelineModel, text: string) => findRows(m, { text, filters: [] });
  const hits = (m: TimelineModel, query: string) => [...(search(m, query)?.hits ?? [])];

  it("does not search under 2 characters", () => {
    expect(search(model, "e")).toBeUndefined();
  });

  it("matches by id, title and assignee, without capitals and accents", () => {
    expect(hits(model, "#124")).toEqual(["i124"]);
    expect(hits(model, "ana ru")).toEqual(["i124"]);
    expect(hits(model, "wire")).toEqual(["t125"]);
  });

  it("gives examples from the item rows that find one", () => {
    expect(findExamples(model)).toEqual(["#124", "Export the report", "Ána Ruiz"]);
    for (const shown of [model, team])
      for (const text of findExamples(shown)) expect(hits(shown, text)).not.toEqual([]);
  });

  it("looks into closed items and folded people, and matches a pull request's Task", () => {
    expect(hits(team, "anadir")).toEqual(["u3/t201"]);
    expect(hits(team, "305")).toEqual(["u3/p41"]);
    expect(hits(team, "serialise")).toEqual(["u3/p41"]);
    expect(hits(team, "[web]")).toEqual(["u3/i130"]);
  });

  it("keeps lit the item and the section around a match", () => {
    const found = search(team, "anadir")!;
    expect([...found.lit].sort()).toEqual(
      ["u3/i130", "u3/t201", sectionToken("u3", "inProgress")].sort(),
    );
  });

  it("counts the same item under two people twice, in order from the top", () => {
    expect(search(team, "export the report")!.targets).toEqual([
      { token: "i124" },
      { token: "u3/i124" },
    ]);
  });

  it("matches a person's name on their items, in Whole team only", () => {
    expect(hits(team, "user three")).toEqual(["u3/i130", "u3/i124"]);
    expect(hits(model, "daniel")).toEqual([]);
  });

  it("takes the words from the row, its Task and the person", () => {
    expect(hits(team, "serialise rows")).toEqual(["u3/p41"]);
    expect(hits(team, "three export")).toEqual(["u3/i124"]);
  });

  it("takes similar words only when nothing has the ones typed", () => {
    expect([hits(model, "exprot"), search(model, "exprot")?.similar]).toEqual([["i124"], true]);
    expect(search(model, "export")?.similar).toBe(false);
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

describe.each(PROCESSES)("filters on the timeline (%s)", (slug) => {
  const backlog = teamBacklogOf(slug);
  const typeOf = (kind: "requirement" | "task") =>
    backlog.levels.find((l) => l.kind === kind)!.types[0]!;
  const itemType = typeOf("requirement");
  const taskType = typeOf("task");
  const ref = (id: number, type: string) => ({
    kind: "item" as const,
    id,
    type: { name: type, color: "#000000", icon: "" },
    state: { name: "", category: "InProgress" as const },
  });
  const row = (
    id: string,
    label: TimelineRow["label"],
    extra: Partial<TimelineRow> = {},
  ): TimelineRow => ({
    id,
    kind: label.ref.kind === "item" ? "item" : "pr",
    label,
    spans: [],
    marks: [],
    expandable: false,
    ...extra,
  });
  const pr = (id: string, number: number, title: string, task?: number): TimelineRow =>
    row(
      id,
      {
        ref: { kind: "pr", id: number, prState: "active" },
        title,
        ...(task ? { linkedRef: ref(task, taskType) } : {}),
      },
      task ? { values: { tags: ["db"] } } : {},
    );
  const task = row("t2", { ref: ref(2, taskType), title: "Wire it" }, { values: { tags: ["UI"] } });
  const item = row(
    "i1",
    { ref: ref(1, itemType), title: "Export" },
    {
      values: { tags: ["ui"] },
      expanded: true,
      children: [pr("p10", 10, "Rows of the export"), pr("p11", 11, "Schema", 3), task],
    },
  );
  const other = row("i4", { ref: ref(4, itemType), title: "Import" }, { inside: [] });
  other.inside = [pr("p12", 12, "Parser")];
  const review = pr("r13", 13, "Review of the parser");
  const section = (rows: TimelineRow[], id: "inProgress" | "waiting" = "inProgress") => ({
    id,
    title: "",
    folded: true,
    summary: "",
    rows,
  });
  const model: TimelineModel = {
    ...NO_TEAM,
    sections: [section([item, other]), section([review], "waiting")],
    footer: { loading: "", asleep: [] },
    iterations: [],
    state: "ready",
    view: {} as TimelineModel["view"],
    typeOrder: typesByLevel([backlog]),
  };
  const tags = (...values: string[]): Filter => ({ property: "tags", values });
  const find = (filters: Filter[], text = "") => findRows(model, { text, filters })!;

  it("filters item and Task rows, a pull request row that names a Task standing for it", () => {
    expect([...find([tags("ui")]).hits]).toEqual(["i1", "t2"]);
    expect([...find([tags("db")]).hits]).toEqual(["p11"]);
    expect([...find([{ property: "type", values: [taskType] }]).hits]).toEqual(["p11", "t2"]);
  });

  it("keeps a pull request lit with its item without matching, and fades a review", () => {
    const found = find([tags("ui")]);
    expect([...found.lit].sort()).toEqual(
      ["i1", "p10", "t2", sectionToken(undefined, "inProgress")].sort(),
    );
    expect(found.targets).toEqual([{ token: "i1" }, { token: "t2" }]);
  });

  it("matches a pull request by the text when its item passes the filters", () => {
    expect([...find([tags("ui")], "rows of").hits]).toEqual(["p10"]);
    expect([...find([tags("ui")], "parser").hits]).toEqual([]);
    // "None": the item with no tag, closed, and its pull request.
    const none = find([{ property: "tags", values: [], none: true }], "parser");
    expect([...none.hits]).toEqual(["p12"]);
    expect([...none.lit].sort()).toEqual(
      ["i4", "p12", sectionToken(undefined, "inProgress")].sort(),
    );
    expect([...findRows(model, { text: "parser", filters: [] })!.hits]).toEqual(["p12", "r13"]);
  });

  it("offers Type and Tags, with each work item counted once", () => {
    expect(findProperties(model)).toEqual(["type", "tags"]);
    expect(findProperties({ ...model, sections: [section([review], "waiting")] })).toEqual([]);
    expect(findValues(model, "tags")).toEqual({
      rows: [
        { key: "db", label: "db", count: 1 },
        { key: "ui", label: "ui", count: 2 },
      ],
      none: 1,
    });
    expect(findTypes(model).map((t) => t.name)).toEqual([itemType, taskType]);
    expect(findValues(model, "type").rows.map((r) => [r.key, r.count])).toEqual([
      [itemType, 2],
      [taskType, 2],
    ]);
  });
});

describe("types by level", () => {
  it("lines up the levels of two processes", () => {
    const [scrum, basic] = [teamBacklogOf("scrum"), teamBacklogOf("basic")];
    const order = typesByLevel([scrum, undefined, basic]);
    const height = (type: string) => order.indexOf(type);
    for (const backlog of [scrum, basic]) {
      for (let i = 1; i < backlog.levels.length; i++)
        expect(height(backlog.levels[i - 1]!.types[0]!)).toBeLessThan(
          height(backlog.levels[i]!.types[0]!),
        );
    }
    expect(new Set(order).size).toBe(order.length);
  });
});
