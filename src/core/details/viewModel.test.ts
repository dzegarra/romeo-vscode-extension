import { describe, expect, it, vi } from "vitest";
import { projectAnswer, type ProjectSlug } from "../../../test/fixtures";
import { detailsInputsOf, itemsOf } from "../../../test/support/detailsFixtures";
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
  branches: { rows: [], canNewBranch: false },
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
    expect(plain.actions).toEqual({ more: ["reload"] });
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

// 012/SC-004 (T063): a deleted linked item and a PR of an unreadable repository are left out
// silently: the model builds, and nothing in it speaks of an error.
describe("silence (SC-004)", () => {
  const GONE = 999_901;
  const url = (id: number) => `https://dev.azure.com/example-org/_apis/wit/workItems/${id}`;
  const SILENT = /error|refused|warning|unreadable|not found|deleted|cannot|could not|failed to/i;

  it.each(SLUGS)("%s: the parts with a missing link are built without it", (slug) => {
    const base = itemsOf(slug)[0]!;
    const i = detailsInputsOf(slug, base.id);
    const item = {
      ...i.item!,
      relations: [
        ...(i.item!.relations ?? []),
        { rel: "System.LinkTypes.Hierarchy-Forward", url: url(GONE), attributes: {} },
        { rel: "System.LinkTypes.Dependency-Reverse", url: url(GONE + 1), attributes: {} },
        { rel: "System.LinkTypes.Dependency-Forward", url: url(GONE + 2), attributes: {} },
        {
          rel: "ArtifactLink",
          url: "vstfs:///Git/PullRequestId/00000000-0000-0000-0000-000000000001%2F00000000-0000-0000-0000-000000000002%2F4242",
          attributes: { name: "Pull Request" },
        },
      ],
    };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const m = buildDetailsViewModel({
        ...i,
        item,
        // The PR's repository could not be read: the store leaves the PR out of the activity.
        activity: { state: "ready", updates: [], pullRequests: [] },
      });
      expect(m.status).toBe("ready");
      const ids = [
        ...m.children.rows.map((r) => r.id),
        ...m.dependencies.predecessors.map((r) => r.id),
        ...m.dependencies.successors.map((r) => r.id),
        ...m.beforeCompletion.items.flatMap((b) => (b.kind === "predecessor" ? [b.id] : [])),
      ];
      expect(ids.filter((id) => id >= GONE)).toEqual([]);
      expect(m.activity.state).toBe("ready");
      expect(m.activity.events.some((e) => e.text.includes("4242"))).toBe(false);
      expect(m.stateBar?.refused).toBeUndefined();
      expect(m.stateBar?.conflict).toBeUndefined();
      expect(JSON.stringify(m)).not.toMatch(SILENT);
      expect(warn).not.toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
      error.mockRestore();
    }
  });
});
