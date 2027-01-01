import { describe, expect, it, vi } from "vitest";
import { listOf } from "../../test/support/myWorkFixtures";
import { processModelOf } from "../../test/support/processFixtures";
import { teamOf } from "../../test/support/teamFixtures";
import type { TypeFieldInfo } from "../azdo/endpoints/wit";
import type { FilterFieldsMessage } from "../core/find/filterFields";
import { fieldProperty, passesFilters } from "../core/find/filters";
import { drawnItems } from "../core/timeline/addedFields";
import { DEFAULT_VIEW, type TimelineModel, type TimelineRow } from "../core/timeline/types";
import { branchFacts } from "../core/sidebar/testing/facts";
import { parseTimelineMessage } from "../webview/timelineProtocol";
import { FilterFieldsStore } from "./filterFieldsStore";
import { allCards } from "./sidebarFacts";
import { TimelineController } from "./timelineController";

const flush = () => new Promise((r) => setTimeout(r, 0));
const REF = "Custom.Colour";

const rowsOf = (model: TimelineModel): TimelineRow[] =>
  model.sections.flatMap((s) => s.rows.flatMap((r) => [r, ...(r.children ?? [])]));

/** Two projects: the first card is in "Other", whose types lack the field unless `both`. */
function setup(opts: { both?: boolean; visible?: boolean } = {}) {
  const team = teamOf("agile");
  const list = listOf("agile");
  const other = allCards(list)[0]!.id;
  const projectOf = (id: number) => (id === other ? "Other" : "Proj");
  const saved: Record<string, unknown> = {};
  const storage = {
    get: <T>(k: string) => saved[k] as T | undefined,
    update: (k: string, v: unknown) => {
      saved[k] = v;
      return Promise.resolve();
    },
  };
  const filterFieldsStore = new FilterFieldsStore(storage);
  let failing = false;
  const catalogue = {
    projectFields: vi.fn(async () => {
      if (failing) throw new Error("no");
      return [{ referenceName: REF, name: "Colour", type: "string" }];
    }),
    typeFields: vi.fn(async (_org: string, project: string): Promise<TypeFieldInfo[]> =>
      project === "Other" && !opts.both
        ? []
        : [{ referenceName: REF, alwaysRequired: false, allowedValues: [] }],
    ),
    clear: vi.fn(),
  };
  const posted: FilterFieldsMessage[] = [];
  const update = vi.fn();
  const controller = new TimelineController({
    store: {
      choices: async () =>
        team.sprints.map((s) => ({
          id: s.id,
          name: s.name,
          team: team.name,
          current: s.id === team.current!.id,
          chosen: s.id === team.current!.id,
        })),
      chooseIterations: async () => undefined,
      request: () => undefined,
      history: () => undefined,
      refresh: () => undefined,
      onDidChange: vi.fn(),
      requestPrs: () => undefined,
      prHistory: () => undefined,
      requestCommits: () => undefined,
      commits: () => undefined,
    },
    update,
    current: () => ({
      list,
      process: processModelOf("agile"),
      meId: "me",
      project: "Proj",
      item: (id) => ({
        id,
        fields: {
          "System.TeamProject": projectOf(id),
          ...(id === other ? {} : { [REF]: "red" }),
        },
      }),
    }),
    workBase: () => ({
      org: "org",
      project: "Proj",
      projectId: "p",
      user: { id: "me" },
      userRevision: 0,
      process: processModelOf("agile"),
      backlogs: new Map(),
    }),
    teams: async () => [team],
    otherIterations: async () => ({ list: { groups: [] }, items: new Map() }),
    facts: () => ({ branches: branchFacts() }),
    settings: () => DEFAULT_VIEW,
    storage,
    openItem: () => undefined,
    visible: () => opts.visible ?? true,
    now: () => new Date(`${team.current!.start}T12:00:00`),
    fields: { store: filterFieldsStore, catalogue, post: (m) => posted.push(m) },
  });
  const model = async () => {
    // The teams load, then the fields of the rows drawn.
    controller.model();
    await flush();
    controller.model();
    await flush();
    return controller.model();
  };
  return {
    controller,
    model,
    catalogue,
    posted,
    update,
    filterFieldsStore,
    other,
    fail: (value: boolean) => (failing = value),
  };
}

describe("TimelineController added fields", () => {
  it("reads no field until More filters… opens", async () => {
    const t = setup();
    const model = await t.model();
    expect(model.addedFields).toBeUndefined();
    expect(t.catalogue.projectFields).not.toHaveBeenCalled();
    expect(t.posted).toEqual([]);

    await t.controller.handle({ type: "filterFields" });
    expect(t.posted[0]).toMatchObject({ state: "loading" });
    await flush();
    expect(t.posted.at(-1)).toMatchObject({ state: "ready", offered: [{ ref: REF }] });
  });

  it("adds to each project that has the field, and puts the values on the rows", async () => {
    const t = setup();
    await t.model();
    await t.controller.handle({ type: "filterFields" });
    await flush();
    t.update.mockClear();
    await t.controller.handle({ type: "addFilterField", ref: REF });
    expect(t.update).toHaveBeenCalled();
    expect(t.filterFieldsStore.list("org", ["Proj"])).toEqual([REF]);
    expect(t.filterFieldsStore.list("org", ["Other"])).toEqual([]);

    const model = await t.model();
    expect(model.addedFields).toMatchObject([{ ref: REF, state: "ready" }]);
    const rows = rowsOf(model).filter((r) => r.kind !== "pr");
    expect(rows.some((r) => r.values?.fields?.[REF] === "red")).toBe(true);
    expect(drawnItems(model).length).toBeGreaterThan(1);
    expect(t.posted.at(-1)).toMatchObject({ offered: [] });
  });

  it("gives no None to a type that lacks the field in its own project", async () => {
    const t = setup();
    t.filterFieldsStore.add("org", ["Proj"], REF);
    const model = await t.model();
    const row = rowsOf(model).find((r) => r.label.ref.id === t.other)!;
    expect(row.values?.lacks).toEqual([REF]);
    const type = row.label.ref.kind === "item" ? row.label.ref.type.name : "";
    const property = fieldProperty(REF);
    const none = [{ property, values: [], none: true as const }];
    const typesWith = { [property]: model.addedFields![0]!.types };
    expect(passesFilters({ ...row.values, type }, none, typesWith)).toBe(false);
    expect(passesFilters({ type }, none, { [property]: [type] })).toBe(true);
  });

  it("has None for the type in a project that has the field", async () => {
    const t = setup({ both: true });
    t.filterFieldsStore.add("org", ["Proj"], REF);
    const model = await t.model();
    const row = rowsOf(model).find((r) => r.label.ref.id === t.other)!;
    expect(row.values?.lacks).toBeUndefined();
  });

  it("says a failed read and tries again with Retry", async () => {
    const t = setup();
    t.fail(true);
    t.filterFieldsStore.add("org", ["Proj"], REF);
    expect((await t.model()).addedFields).toMatchObject([{ ref: REF, state: "failed" }]);
    await t.controller.handle({ type: "filterFields" });
    await flush();
    expect(t.posted.at(-1)).toMatchObject({ state: "failed" });

    t.fail(false);
    await t.controller.handle({ type: "filterFields" });
    await flush();
    expect(t.posted.at(-1)).toMatchObject({ state: "ready" });
    expect(t.controller.model().addedFields).toMatchObject([{ name: "Colour", state: "ready" }]);
  });

  it("removes from all projects, and redraws only a shown page", async () => {
    const t = setup({ both: true });
    await t.model();
    t.update.mockClear();
    t.filterFieldsStore.add("org", ["Proj", "Other"], REF);
    expect(t.update).toHaveBeenCalled();
    await t.model();
    await t.controller.handle({ type: "removeFilterField", ref: REF });
    expect(t.filterFieldsStore.list("org", ["Proj", "Other"])).toEqual([]);
    expect(t.controller.model().addedFields).toBeUndefined();

    const hidden = setup({ visible: false });
    hidden.filterFieldsStore.add("org", ["Proj"], REF);
    expect(hidden.update).not.toHaveBeenCalled();
  });

  it("parses the page's messages", () => {
    expect(parseTimelineMessage({ type: "filterFields" })).toEqual({ type: "filterFields" });
    expect(parseTimelineMessage({ type: "addFilterField", ref: REF })).toEqual({
      type: "addFilterField",
      ref: REF,
    });
    expect(parseTimelineMessage({ type: "removeFilterField", ref: "" })).toBeUndefined();
  });
});
