import { describe, expect, it } from "vitest";
import { listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import type { ProjectSlug } from "../../../test/fixtures";
import type { MyWorkList, WorkItemCard } from "../myWork/model";
import { NO_FILTERS, type FilterSet } from "../../webview/protocol";
import { applyFilters, searchHints, type FilterInput } from "./filters";

const SLUGS: ProjectSlug[] = ["basic", "agile", "scrum", "cmmi", "agile-custom"];
const cardsOf = (list: MyWorkList): WorkItemCard[] =>
  list.groups.flatMap((g) => [
    ...g.cards.open,
    ...g.cards.closed,
    ...g.other.open,
    ...g.other.closed,
  ]);
const input = (slug: ProjectSlug, extra: Partial<FilterInput> = {}): FilterInput => ({
  list: listOf(slug),
  process: processModelOf(slug),
  filters: NO_FILTERS,
  search: "",
  ...extra,
});
const passing = (slug: ProjectSlug, extra: Partial<FilterInput> = {}) =>
  [...applyFilters(input(slug, extra)).passing].sort((a, b) => a - b);
const hide = (f: Partial<FilterSet>): FilterSet => ({ ...NO_FILTERS, ...f });

describe("applyFilters: search (010 T028, FR-008, story 4.1)", () => {
  it("CMMI: typing an id leaves only that card", () => {
    expect(passing("cmmi", { search: "41" })).toEqual([41]);
    expect(passing("cmmi", { search: "#41" })).toEqual([41]);
  });

  it("matches the title, case-insensitive", () => {
    const list = listOf("scrum");
    const c = cardsOf(list).find((x) => x.id === 28)!;
    const word = c.title.split(" ").at(-1)!.toUpperCase();
    expect(passing("scrum", { list, search: word })).toContain(28);
  });

  it("matches a linked branch name (Agile #17 links feature/16-store-cards)", () => {
    const list = listOf("agile", undefined, {
      edit: (items) => {
        items.get(17)!.fields["System.AssignedTo"] = items.get(16)!.fields["System.AssignedTo"];
      },
    });
    expect(passing("agile", { list, search: "16-STORE" })).toEqual([17]);
  });

  it("an empty or blank search keeps every card", () => {
    for (const slug of SLUGS) {
      const all = cardsOf(listOf(slug))
        .map((c) => c.id)
        .sort((a, b) => a - b);
      expect(passing(slug, { search: "  " })).toEqual(all);
    }
  });

  it("task rows are never filtered: a search on a task's title keeps no card for it", () => {
    // #3 is a task row inside Basic #2; the search looks at cards only.
    expect(passing("basic", { search: "3" }).includes(2)).toBe(false);
  });
});

describe("applyFilters: the values present (FR-020, story 4.2–4.3)", () => {
  it.each(SLUGS)("%s: only types and categories some card has", (slug) => {
    const r = applyFilters(input(slug));
    const cards = cardsOf(listOf(slug));
    expect(new Set(r.panel.groups.type.map((v) => v.value))).toEqual(
      new Set(cards.map((c) => c.type)),
    );
    expect(new Set(r.panel.groups.category.map((v) => v.value))).toEqual(
      new Set(cards.map((c) => c.category)),
    );
    expect(r.panel.groups.prStatus).toBeUndefined(); // no 008 facts yet
  });

  it("Basic offers no Resolved or Removed; Scrum no Resolved", () => {
    const cats = (slug: ProjectSlug) =>
      applyFilters(input(slug)).panel.groups.category.map((v) => v.value);
    expect(cats("basic")).toEqual(["InProgress", "Proposed", "Completed"]);
    expect(cats("scrum")).not.toContain("Resolved");
  });

  it("categories in 004's order with 004's labels, never state names", () => {
    const r = applyFilters(input("agile-custom"));
    expect(r.panel.groups.category.map((v) => [v.value, v.label])).toEqual([
      ["InProgress", "In progress"],
      ["Proposed", "Not started"],
      ["Unknown", "State not in the process"],
      ["Completed", "Completed"],
    ]);
  });

  it("types in backlog order (portfolio, requirement, task, other) with the process's colours", () => {
    const r = applyFilters(input("agile-custom"));
    const names = r.panel.groups.type.map((v) => v.value);
    // Inside a level, the process's type order.
    expect(names.slice(0, 2)).toEqual(["Epic", "Feature"]);
    expect(new Set(names.slice(2, 4))).toEqual(new Set(["User Story", "Spike"]));
    expect(names.slice(4)).toEqual(["Bug", "Issue"]);
    expect(r.panel.groups.type.every((v) => /^#[0-9a-f]{6}$/i.test(v.color ?? ""))).toBe(true);
  });
});

describe("applyFilters: hiding values", () => {
  it("CMMI: hiding Proposed removes every not-started card, and the badge reads 1", () => {
    const r = applyFilters(input("cmmi", { filters: hide({ hiddenCategories: ["Proposed"] }) }));
    expect([...r.passing].sort((a, b) => a - b)).toEqual([36, 43, 44]);
    expect(r.panel.hiddenInUse).toBe(1);
    expect(r.hiddenByFilters).toBe(2);
    expect(r.panel.groups.category.find((v) => v.value === "Proposed")?.hidden).toBe(true);
  });

  it("hiding a type", () => {
    expect(passing("scrum", { filters: hide({ hiddenTypes: ["Bug"] }) })).toEqual([24, 28, 31]);
  });

  it("the badge counts only hidden values some card has (Edge Cases)", () => {
    const r = applyFilters(
      input("basic", {
        filters: hide({ hiddenCategories: ["Resolved", "Proposed"], hiddenTypes: ["Gone"] }),
      }),
    );
    expect(r.panel.hiddenInUse).toBe(1);
    expect(r.panel.filters.hiddenCategories).toEqual(["Resolved", "Proposed"]); // kept for later
  });

  it("a search and filters together; hiddenByFilters counts only what the filters hide", () => {
    const r = applyFilters(
      input("cmmi", { search: "4", filters: hide({ hiddenCategories: ["Proposed"] }) }),
    );
    expect([...r.passing].sort((a, b) => a - b)).toEqual([43, 44]);
    expect(r.hiddenByFilters).toBe(2); // #40 and #41 match the search, the filter hides them
  });

  it("the default hides nothing", () => {
    for (const slug of SLUGS) {
      const r = applyFilters(input(slug));
      expect(r.hiddenByFilters).toBe(0);
      expect(r.panel.hiddenInUse).toBe(0);
    }
  });
});

describe("applyFilters: pass-through (story 4.5, Edge Cases)", () => {
  it("a card being worked on skips the category and PR filters, not type or search", () => {
    const f = hide({ hiddenCategories: ["Proposed"] });
    expect(passing("cmmi", { filters: f, workingOn: new Set([40]) })).toContain(40);
    expect(
      passing("cmmi", {
        filters: hide({ hiddenTypes: ["Requirement"] }),
        workingOn: new Set([40]),
      }),
    ).not.toContain(40);
    expect(passing("cmmi", { search: "zzz", workingOn: new Set([40]) })).toEqual([]);
  });

  it("the revealed item skips every filter and the search", () => {
    const f = hide({ hiddenCategories: ["Proposed"], hiddenTypes: ["Requirement"] });
    expect(passing("cmmi", { filters: f, search: "zzz", revealId: 40 })).toEqual([40]);
  });
});

describe("applyFilters: pull request status (008 later)", () => {
  it("with a status per card, the PR group lists the statuses present, No PR included", () => {
    const r = applyFilters(
      input("cmmi", {
        prStatusOf: (c) => (c.id === 36 ? "ready" : "none"),
        prStatusLabel: (s) => (s === "ready" ? "Ready" : s),
        filters: hide({ hiddenPrStatuses: ["none"] }),
      }),
    );
    expect(r.panel.groups.prStatus?.map((v) => [v.value, v.label, v.hidden])).toEqual([
      ["ready", "Ready", false],
      ["none", "No PR", true],
    ]);
    expect([...r.passing]).toEqual([36]);
  });
});

describe("applyFilters: time", () => {
  it("200 cards in under 20 ms", () => {
    const base = cardsOf(listOf("scrum"));
    const many: WorkItemCard[] = Array.from({ length: 200 }, (_, i) => ({
      ...base[i % base.length]!,
      id: 1000 + i,
      branchRefs: [{ repoId: "r", branch: `feature/${i}-thing` }],
    }));
    const list: MyWorkList = {
      groups: [
        {
          ...listOf("scrum").groups[0]!,
          cards: { open: many, closed: [] },
          other: { open: [], closed: [] },
        },
      ],
    };
    const run = () =>
      applyFilters(
        input("scrum", {
          list,
          search: "thing",
          filters: hide({ hiddenCategories: ["Proposed"] }),
        }),
      );
    run(); // warm up
    const t = performance.now();
    const r = run();
    expect(performance.now() - t).toBeLessThan(20);
    expect(r.passing.size).toBeGreaterThan(0);
  });
});

describe("searchHints (rotating placeholders of the search): examples from the list", () => {
  it("a card's id, another card's title, and a linked branch", () => {
    const list = listOf("agile", undefined, {
      edit: (items) => {
        items.get(17)!.fields["System.AssignedTo"] = items.get(16)!.fields["System.AssignedTo"];
      },
    });
    const cards = list.groups.flatMap((g) => g.cards.open);
    expect(searchHints(list)).toEqual([
      `#${cards[0]!.id}`,
      cards[1]!.title,
      "feature/16-store-cards",
    ]);
  });

  it("no linked branch: no branch example, never a made-up one", () => {
    const list = listOf("cmmi");
    const cards = list.groups.flatMap((g) => g.cards.open);
    expect(searchHints(list)).toEqual(["#36", cards[1]!.title]);
  });

  it("one card: its id and its title", () => {
    const list = listOf("cmmi");
    const one = cardsOf(list)[0]!;
    expect(
      searchHints({
        groups: [
          {
            ...list.groups[0]!,
            cards: { open: [one], closed: [] },
            other: { open: [], closed: [] },
          },
        ],
      }),
    ).toEqual([`#${one.id}`, one.title]);
  });

  it("no card: no hint", () => {
    expect(searchHints({ groups: [] })).toEqual([]);
  });

  it("no hint starts with the word Search", () => {
    for (const slug of SLUGS)
      expect(searchHints(listOf(slug)).some((h) => /^search\b/i.test(h))).toBe(false);
  });
});
