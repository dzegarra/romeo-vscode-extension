import { describe, expect, it } from "vitest";
import { listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import { teamOf } from "../../../test/support/teamFixtures";
import type { ProjectSlug } from "../../../test/fixtures";
import { buildViewModel, type ViewModelInput } from "../myWork/viewModel";
import { groupCurrentSprints } from "../sprints/group";
import { buildSidebarViewModel } from "./viewModel";

const SLUGS: ProjectSlug[] = ["basic", "agile", "scrum", "cmmi", "agile-custom"];
const clock = (ms: number) => new Date(ms).toISOString().slice(11, 16);
const ready = {
  kind: "ready" as const,
  connection: { org: "example-org", project: "My project" },
};

export function sidebarInput(
  slug: ProjectSlug,
  today = "2026-11-14",
  extra: Partial<ViewModelInput> = {},
): ViewModelInput {
  return {
    connection: ready,
    list: {
      kind: "ready",
      data: {
        list: listOf(slug),
        groups: groupCurrentSprints([teamOf(slug)]),
        process: processModelOf(slug),
        loadedAt: Date.UTC(2026, 10, 14, 14, 20),
      },
    },
    today,
    clock,
    ...extra,
  };
}

describe("buildSidebarViewModel wraps 004's view model (010 T009, slice A)", () => {
  it.each(SLUGS)("%s: work.groups are 004's groups; Now and PRs are not there yet", (slug) => {
    const input = sidebarInput(slug);
    const base = buildViewModel(input);
    const vm = buildSidebarViewModel(input);
    expect(vm.work.groups).toEqual(base.groups);
    expect(vm.now).toBeUndefined();
    expect(vm.prs).toBeUndefined();
    expect(vm.itemUrl).toBe(base.itemUrl);
    expect(vm.work.hiddenByFilters).toBe(0);
  });

  it("viewState passes through unchanged (a connection state)", () => {
    const input = sidebarInput("agile", "2026-11-14", {
      connection: { kind: "signIn", org: "example-org" },
    });
    const vm = buildSidebarViewModel(input);
    expect(vm.viewState).toEqual(buildViewModel(input).viewState);
    expect(vm.work.groups).toEqual([]);
  });

  it("the banner passes through unchanged (throttled)", () => {
    const input = sidebarInput("scrum", "2026-11-14", {
      throttledUntil: Date.UTC(2026, 10, 14, 15, 0),
    });
    const vm = buildSidebarViewModel(input);
    expect(vm.banner).toEqual(buildViewModel(input).banner);
    expect(vm.banner?.kind).toBe("throttled");
  });
});

describe("strip and tabs in the sidebar view model (010 T019)", () => {
  it("Agile: the strip shows Iteration 2 with its days left; Work counts 004's cards", () => {
    const vm = buildSidebarViewModel(sidebarInput("agile"));
    expect(vm.strip).toMatchObject({ name: "Iteration 2", daysLeft: 5 });
    expect(vm.tabs.work).toEqual({ count: 4, highlight: false, label: "Work, 4 items" });
    expect(vm.tabs.now).toBeUndefined();
    expect(vm.tabs.prs).toBeUndefined();
  });

  it.each(SLUGS)("%s: Work counts every card listed, closed included", (slug) => {
    const vm = buildSidebarViewModel(sidebarInput(slug));
    const cards = vm.work.groups.flatMap((g) => [
      ...g.sections.flatMap((s) => s.cards),
      ...g.closed,
    ]);
    expect(vm.tabs.work.count).toBe(cards.length);
  });

  it("while the list loads: a skeleton strip", () => {
    const vm = buildSidebarViewModel({ ...sidebarInput("agile"), list: { kind: "loading" } });
    expect(vm.strip).toEqual({ skeleton: true });
  });

  it("not connected, or no sprint: no strip", () => {
    expect(
      buildSidebarViewModel({ ...sidebarInput("agile"), connection: { kind: "noProject" } }).strip,
    ).toBeUndefined();
    expect(
      buildSidebarViewModel({ ...sidebarInput("agile"), list: { kind: "noSprint", teams: ["x"] } })
        .strip,
    ).toBeUndefined();
  });
});

describe("search and filters in the sidebar view model (010 T030, FR-010)", () => {
  const ids = (vm: ReturnType<typeof buildSidebarViewModel>) =>
    vm.work.groups
      .flatMap((g) => [...g.sections.flatMap((s) => s.cards), ...g.closed])
      .map((c) => c.id);

  it("CMMI: a search on an id leaves one card; the Work count follows", () => {
    const vm = buildSidebarViewModel({ ...sidebarInput("cmmi"), search: "41" });
    expect(ids(vm)).toEqual([41]);
    expect(vm.tabs.work.count).toBe(1);
    expect(vm.work.groups[0]!.sections.map((s) => s.category)).toEqual(["Proposed"]);
    expect(vm.work.groups[0]!.header).toEqual(
      buildViewModel(sidebarInput("cmmi")).groups[0]!.header,
    );
  });

  it("CMMI: hiding Proposed: no Not started section, the badge 1, 2 hidden by filters", () => {
    const vm = buildSidebarViewModel({
      ...sidebarInput("cmmi"),
      filters: { hiddenTypes: [], hiddenCategories: ["Proposed"], hiddenPrStatuses: [] },
    });
    expect(vm.work.groups[0]!.sections.map((s) => s.category)).not.toContain("Proposed");
    expect(vm.work.filters?.hiddenInUse).toBe(1);
    expect(vm.work.hiddenByFilters).toBe(2);
  });

  it("a search that matches nothing leaves no group", () => {
    const vm = buildSidebarViewModel({ ...sidebarInput("scrum"), search: "no such thing" });
    expect(vm.work.groups).toEqual([]);
    expect(vm.tabs.work.count).toBe(0);
  });

  it("an empty sprint keeps its group (004), even with a search", () => {
    const input = sidebarInput("agile");
    const empty = { ...input.list } as typeof input.list & { kind: "ready" };
    const list = {
      ...empty,
      data: {
        ...empty.data,
        list: {
          groups: empty.data.list.groups.map((g) => ({
            ...g,
            cards: { open: [], closed: [] },
            other: { open: [], closed: [] },
          })),
        },
      },
    };
    const vm = buildSidebarViewModel({ ...input, list, search: "x" });
    expect(vm.work.groups).toHaveLength(1);
  });

  it("the revealed item passes the filters and the search", () => {
    const vm = buildSidebarViewModel({
      ...sidebarInput("cmmi"),
      search: "zzz",
      filters: { hiddenTypes: [], hiddenCategories: ["Proposed"], hiddenPrStatuses: [] },
      revealId: 40,
    });
    expect(ids(vm)).toEqual([40]);
  });

  it.each(SLUGS)("%s: the filter panel offers the values present", (slug) => {
    const vm = buildSidebarViewModel(sidebarInput(slug));
    expect(vm.work.filters?.groups.type.length).toBeGreaterThan(0);
    expect(vm.work.filters?.groups.category.length).toBeGreaterThan(0);
  });
});

describe("search hints in the view model", () => {
  it("CMMI: from the list", () => {
    const hints = buildSidebarViewModel(sidebarInput("cmmi")).work.searchHints!;
    expect(hints[0]).toBe("#36");
    expect(hints).toHaveLength(2);
  });
});
