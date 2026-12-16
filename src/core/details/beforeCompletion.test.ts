import { describe, expect, it } from "vitest";
import { loadFixture, manifest, PROJECT_SLUGS, type ProjectSlug } from "../../../test/fixtures";
import { detailsInputsOf, itemsOf } from "../../../test/support/detailsFixtures";
import type { DetailsInputs, TypeRequirements, TypeRule } from "./inputs";
import { DEFAULT_DETAILS_SETTINGS } from "./inputs";
import { buildBeforeCompletion } from "./beforeCompletion";

const SLUGS = PROJECT_SLUGS.filter((s) => manifest().details?.projects[s]);

interface Recorded {
  slug: ProjectSlug;
  typeSlug: string;
  typeName: string;
  requirements: TypeRequirements;
}

/** The recorded fields and rules of every type, with the type's name found by the rules' URL. */
function recorded(): Recorded[] {
  const out: Recorded[] = [];
  for (const slug of SLUGS) {
    const process = detailsInputsOf(slug, itemsOf(slug)[0]!.id).process!;
    for (const typeSlug of manifest().details!.projects[slug]!.types) {
      const fields = loadFixture<{
        value: { referenceName: string; alwaysRequired?: boolean }[];
      }>(`${slug}/type-fields/${typeSlug}.json`).value;
      const rules = loadFixture<{ value: (TypeRule & { url: string })[] }>(
        `${slug}/type-rules/${typeSlug}.json`,
      ).value;
      const ref = /workItemTypes\/([^/]+)\/rules/.exec(rules[0]!.url)![1]!;
      const type = process.types.find((t) => t.referenceName === ref);
      if (!type) continue;
      out.push({
        slug,
        typeSlug,
        typeName: type.name,
        requirements: {
          alwaysRequired: fields.filter((f) => f.alwaysRequired).map((f) => f.referenceName),
          typeFields: fields.map((f) => f.referenceName),
          rules,
        },
      });
    }
  }
  return out;
}

/** An item of the type, in its first not-completed state, with only the fields given. */
function inputsFor(
  r: Recorded,
  fields: Record<string, unknown>,
  extra: Partial<DetailsInputs> = {},
) {
  const base = detailsInputsOf(r.slug, itemsOf(r.slug)[0]!.id);
  const info = base.process!.types.find((t) => t.name === r.typeName)!;
  const open = info.states.find((s) => s.category === "Proposed" || s.category === "InProgress")!;
  const item = {
    id: 9000,
    fields,
    project: "P",
    type: r.typeName,
    state: open.name,
    ...extra.item,
  };
  const inputs: DetailsInputs = {
    ...base,
    linked: [],
    ...extra,
    item,
    requirements: r.requirements,
  };
  return inputs;
}

const run = (i: DetailsInputs) => buildBeforeCompletion(i.item!, i).items;

describe("buildBeforeCompletion: required fields on the recorded rules (R3)", () => {
  const all = recorded();
  it("found the recorded types", () => expect(all.length).toBeGreaterThanOrEqual(7));

  it.each(all.map((r) => [`${r.slug}/${r.typeSlug}`, r] as const))(
    "%s: an empty item lists the required fields, never the copy-rule fields",
    (_n, r) => {
      const required = run(
        inputsFor(r, {
          "System.Title": "T",
          "System.State": "S",
          "System.WorkItemType": "W",
          "System.IterationPath": "P",
          "System.AreaPath": "P",
        }),
      )
        .filter((x) => x.kind === "requiredField")
        .map((x) => (x as { name: string }).name);
      expect(required).not.toContain("Microsoft.VSTS.Common.ClosedDate");
      expect(required).not.toContain("Microsoft.VSTS.Common.ClosedBy");
      // The title is there, the id fields are not read as empty.
      expect(required).not.toContain("System.Title");
      expect(required).not.toContain("System.IterationId");
      expect(new Set(required).size).toBe(required.length);
    },
  );

  it("the rules do make ClosedDate/ClosedBy required where they exist (so the exclusion is real)", () => {
    const withClosed = all.filter((r) =>
      r.requirements.rules!.some((x) =>
        x.actions.some(
          (a) =>
            a.actionType === "makeRequired" &&
            (a.targetField === "Microsoft.VSTS.Common.ClosedDate" ||
              a.targetField === "Microsoft.VSTS.Common.ClosedBy"),
        ),
      ),
    );
    expect(withClosed.length).toBeGreaterThan(0);
  });

  it("a makeRequired field no copy rule fills is listed, with its display name", () => {
    const cmmi = all.find((r) => r.slug === "cmmi" && r.typeSlug === "requirement")!;
    const names = run(
      inputsFor(
        cmmi,
        { "System.Title": "T" },
        {
          fieldMeta: [
            {
              referenceName: "Microsoft.VSTS.CMMI.UserAcceptanceTest",
              name: "User Acceptance Test",
              type: "string",
            },
          ],
        },
      ),
    ).map((x) => (x as { name: string }).name);
    expect(names).toContain("User Acceptance Test");
  });

  it("a filled field is not listed", () => {
    const cmmi = all.find((r) => r.slug === "cmmi" && r.typeSlug === "requirement")!;
    const i = inputsFor(cmmi, {
      "System.Title": "T",
      "Microsoft.VSTS.CMMI.UserAcceptanceTest": "Yes",
    });
    expect(run(i).map((x) => (x as { name: string }).name)).not.toContain(
      "Microsoft.VSTS.CMMI.UserAcceptanceTest",
    );
  });

  it("rules unknown: only alwaysRequired, silently", () => {
    for (const r of all) {
      const i = inputsFor(r, { "System.Title": "T" });
      i.requirements = { ...r.requirements, rules: undefined };
      const names = run(i).map((x) => (x as { name: string }).name);
      for (const n of names) expect(r.requirements.alwaysRequired).toContain(n);
    }
  });

  it("a disabled rule is ignored", () => {
    const rule: TypeRule = {
      conditions: [{ conditionType: "when", field: "System.State", value: "X" }],
      actions: [{ actionType: "makeRequired", targetField: "Custom.A" }],
      isDisabled: true,
    };
    const r = all[0]!;
    const info = detailsInputsOf(r.slug, itemsOf(r.slug)[0]!.id).process!.types.find(
      (t) => t.name === r.typeName,
    )!;
    const done = info.states.find((s) => s.category === "Completed")!.name;
    rule.conditions[0]!.value = done;
    const i = inputsFor(r, { "System.Title": "T" });
    i.requirements = { alwaysRequired: [], typeFields: [], rules: [rule] };
    expect(run(i)).toEqual([]);
    rule.isDisabled = false;
    expect(run(i)).toEqual([{ kind: "requiredField", name: "Custom.A" }]);
  });

  it("no requirements and nothing configured: nothing in the way", () => {
    const i = inputsFor(all[0]!, { "System.Title": "T" });
    delete i.requirements;
    expect(run(i)).toEqual([]);
  });

  it("an item already completed has nothing in the way", () => {
    const r = all[0]!;
    const i = inputsFor(r, {});
    const info = i.process!.types.find((t) => t.name === r.typeName)!;
    i.item = {
      ...i.item!,
      state: info.states.find((s) => s.category === "Completed")!.name,
    };
    i.settings = { ...DEFAULT_DETAILS_SETTINGS, beforeCompletionTags: ["x"] };
    expect(run(i)).toEqual([]);
  });
});

describe("buildBeforeCompletion: team rule alerts (025)", () => {
  const r = recorded()[0]!;
  it("lists the alerts first, then the rest; a completed item lists none", () => {
    const i = inputsFor(r, { "System.Title": "T" });
    i.alerts = [{ message: "Is Active but 1 task is not done" }];
    i.settings = { ...DEFAULT_DETAILS_SETTINGS, beforeCompletionTags: ["x"] };
    expect(run(i)).toEqual([
      { kind: "alert", message: "Is Active but 1 task is not done" },
      ...run({ ...i, alerts: undefined }),
    ]);
    expect(run(i)[1]).toBeDefined();
    const info = i.process!.types.find((t) => t.name === r.typeName)!;
    i.item = { ...i.item!, state: info.states.find((s) => s.category === "Completed")!.name };
    expect(run(i)).toEqual([]);
  });
});

describe("buildBeforeCompletion: snoozed team rule alerts (054)", () => {
  const r = recorded()[0]!;
  it("lists them last, in the given order; a completed item lists none", () => {
    const i = inputsFor(r, { "System.Title": "T" });
    i.alerts = [{ message: "Has no tasks" }];
    i.settings = { ...DEFAULT_DETAILS_SETTINGS, beforeCompletionTags: ["x"] };
    const rest = run(i);
    i.snoozed = [
      { message: "A", until: "until 15:30" },
      { message: "B", until: "until Thu 18 Dec" },
    ];
    expect(run(i)).toEqual([
      ...rest,
      { kind: "snoozedAlert", message: "A", until: "until 15:30" },
      { kind: "snoozedAlert", message: "B", until: "until Thu 18 Dec" },
    ]);
    const info = i.process!.types.find((t) => t.name === r.typeName)!;
    i.item = { ...i.item!, state: info.states.find((s) => s.category === "Completed")!.name };
    expect(run(i)).toEqual([]);
  });
});

describe("buildBeforeCompletion: predecessors", () => {
  const rel = (id: number) => ({
    rel: "System.LinkTypes.Dependency-Reverse",
    url: `https://x/_apis/wit/workItems/${id}`,
  });
  it.each(SLUGS)(
    "%s: open predecessors first, by id, with assignee; closed and unreadable left out",
    (slug) => {
      const base = detailsInputsOf(slug, itemsOf(slug)[0]!.id);
      const types = base.process!.types.filter((t) => !t.disabled);
      const t = types[0]!;
      const state = (c: string) => t.states.find((s) => s.category === c)?.name;
      const open = state("InProgress") ?? state("Proposed")!;
      const done = state("Completed")!;
      const i: DetailsInputs = {
        ...base,
        item: {
          id: 50,
          fields: { "System.Title": "T" },
          project: "P",
          type: t.name,
          state: state("Proposed") ?? open,
          relations: [rel(12), rel(11), rel(13), rel(14)],
        },
        linked: [
          {
            id: 12,
            type: t.name,
            state: open,
            title: "Twelve",
            assignee: { displayName: "Ana", personKey: "aad.ana" },
          },
          { id: 11, type: t.name, state: open, title: "Eleven" },
          { id: 13, type: t.name, state: done, title: "Done" },
        ],
        requirements: {
          alwaysRequired: ["System.Title"],
          typeFields: [],
          rules: [],
        },
      };
      const own = t.states.find((s) => s.name === open)!;
      const st = {
        name: open,
        category: own.category,
        ...(own.color ? { color: own.color.startsWith("#") ? own.color : `#${own.color}` } : {}),
      };
      expect(run(i)).toEqual([
        { kind: "predecessor", id: 11, title: "Eleven", state: st },
        {
          kind: "predecessor",
          id: 12,
          title: "Twelve",
          state: st,
          assignee: "Ana",
          personKey: "aad.ana",
        },
      ]);
      // A state the process lacks: not listed (category unknown).
      i.linked = [{ id: 11, type: t.name, state: "No such state", title: "Eleven" }];
      expect(run(i)).toEqual([]);
    },
  );
});

describe("buildBeforeCompletion: the user's fields and tags", () => {
  const r = recorded()[0]!;
  const withSettings = (fields: string[], tags: string[], item: Record<string, unknown>) => {
    const i = inputsFor(r, { "System.Title": "T", ...item });
    i.requirements = {
      alwaysRequired: [],
      typeFields: ["Custom.A", "Custom.B"],
      rules: [],
    };
    i.settings = {
      ...DEFAULT_DETAILS_SETTINGS,
      beforeCompletionFields: fields,
      beforeCompletionTags: tags,
    };
    return run(i);
  };
  it("lists empty listed fields, ignores fields the type lacks, no duplicates", () => {
    expect(
      withSettings(["Custom.A", "Custom.Z", "Custom.A", "Custom.B"], [], {
        "Custom.B": "v",
      }),
    ).toEqual([{ kind: "listedField", name: "Custom.A" }]);
  });
  it("a field both required and listed appears once", () => {
    const i = inputsFor(r, { "System.Title": "T" });
    i.requirements = {
      alwaysRequired: ["Custom.A"],
      typeFields: ["Custom.A"],
      rules: [],
    };
    i.settings = {
      ...DEFAULT_DETAILS_SETTINGS,
      beforeCompletionFields: ["Custom.A"],
    };
    expect(run(i)).toEqual([{ kind: "requiredField", name: "Custom.A" }]);
  });
  it("lists missing tags, case-insensitively", () => {
    expect(
      withSettings([], ["Reviewed", "qa", "Docs"], {
        "System.Tags": "REVIEWED; Other",
      }),
    ).toEqual([
      { kind: "listedTag", name: "qa" },
      { kind: "listedTag", name: "Docs" },
    ]);
  });
  it("with requirements unknown, listed fields are all checked", () => {
    const i = inputsFor(r, { "System.Title": "T" });
    delete i.requirements;
    i.settings = {
      ...DEFAULT_DETAILS_SETTINGS,
      beforeCompletionFields: ["Custom.A"],
    };
    expect(run(i)).toEqual([{ kind: "listedField", name: "Custom.A" }]);
  });
});
