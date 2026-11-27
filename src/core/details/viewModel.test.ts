import { describe, expect, it } from "vitest";
import { projectAnswer, type ProjectSlug } from "../../../test/fixtures";
import { listOf } from "../../../test/support/myWorkFixtures";
import { allCards } from "../../store/sidebarFacts";
import type { WorkItem } from "../myWork/model";
import { DEFAULT_DETAILS_SETTINGS, type DetailsInputs } from "./inputs";
import { buildDetailsViewModel } from "./viewModel";

const SLUGS: ProjectSlug[] = ["basic", "agile", "scrum", "cmmi"];

function inputsOf(slug: ProjectSlug, extra: Partial<DetailsInputs> = {}): DetailsInputs {
  const w = projectAnswer<{ value: WorkItem[] }>(slug, "workitems.json").value[0]!;
  const fields = w.fields;
  return {
    item: {
      ...w,
      project: String(fields["System.TeamProject"]),
      type: String(fields["System.WorkItemType"]),
      state: String(fields["System.State"]),
    },
    linked: [],
    sprints: [],
    fieldMeta: [],
    now: Date.UTC(2026, 10, 27, 12, 0, 0),
    settings: DEFAULT_DETAILS_SETTINGS,
    ...extra,
  };
}

const empty = {
  richText: [],
  branches: [],
  beforeCompletion: { items: [] },
  dependencies: { predecessors: [], successors: [] },
  activity: { state: "notLoaded", events: [], kinds: [], spansYears: false },
};

describe("buildDetailsViewModel", () => {
  it.each(SLUGS)("an item of %s is ready, with the parts not built yet empty", (slug) => {
    const m = buildDetailsViewModel(inputsOf(slug));
    expect(m.status).toBe("ready");
    expect(m).toMatchObject(empty);
    expect(m.track).toBeUndefined();
    expect(m.header).toMatchObject({ id: inputsOf(slug).item!.id });
    expect(m.stateBar?.states.some((s) => s.current)).toBe(true);
    // No form: one plain group with what the item has (created and changed), no area or iteration.
    expect(m.fields.groups).toHaveLength(1);
    expect(m.fields.groups[0]!.label).toBe("");
    expect(m.fields.groups[0]!.rows.map((f) => f.label)).toEqual(["Created", "Changed"]);
    expect(m.fields.more).toEqual([]);
    expect(m.children.mode).toBe("children");
    expect(m.rev).toBe(inputsOf(slug).item!.rev);
  });

  it("a listed item has the track and actions of 010's rules; a not-listed one has neither", () => {
    const listed = buildDetailsViewModel(
      inputsOf("agile", {
        card: {
          ...allCards(listOf("agile"))[0]!,
          branchRefs: [],
          pullRequestRefs: [],
        },
      }),
    );
    expect(listed.track?.stations).toHaveLength(6);
    expect(listed.actions.primary).toEqual({ action: "createBranch" });
    const plain = buildDetailsViewModel(inputsOf("agile"));
    expect(plain.track).toBeUndefined();
    expect(plain.actions).toEqual({ more: ["reload", "openWeb"] });
  });

  it("no item on a signed-out connection is signedOut", () => {
    const { item: _item, ...rest } = inputsOf("agile");
    const m = buildDetailsViewModel({ ...rest, signedOut: true });
    expect(m.status).toBe("signedOut");
    expect(m).toMatchObject({ ...empty, fields: { groups: [], more: [] } });
  });

  it("an item that cannot be read is unreadable and has no other part", () => {
    const { item: _item, ...rest } = inputsOf("agile");
    const m = buildDetailsViewModel(rest);
    expect(m.status).toBe("unreadable");
    expect(m).toMatchObject({ ...empty, fields: { groups: [], more: [] } });
    expect(m.header).toBeUndefined();
    expect(m.stateBar).toBeUndefined();
    expect(m.rev).toBeUndefined();
  });

  it("nav comes from the host's flags", () => {
    expect(
      buildDetailsViewModel(inputsOf("basic", { nav: { canGoBack: true, pinned: true } })).nav,
    ).toEqual({
      canGoBack: true,
      pinned: true,
    });
    expect(buildDetailsViewModel(inputsOf("basic")).nav).toEqual({
      canGoBack: false,
      pinned: false,
    });
  });
});
