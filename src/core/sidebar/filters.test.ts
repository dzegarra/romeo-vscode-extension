import { describe, expect, it } from "vitest";
import { listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import type { ProjectSlug } from "../../../test/fixtures";
import type { MyWorkList, WorkItemCard } from "../myWork/model";
import { NO_FILTERS, type FilterSet } from "../../webview/protocol";
import { pullRequest } from "./testing/facts";
import {
  applyFilters,
  cardPrStatus,
  searchHints,
  STATE_NOT_IN_PROCESS,
  stateValueOf,
  toggledFilter,
  type FilterInput,
} from "./filters";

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
const mapCards = (list: MyWorkList, f: (c: WorkItemCard) => WorkItemCard): MyWorkList => ({
  groups: list.groups.map((g) => ({
    ...g,
    cards: { open: g.cards.open.map(f), closed: g.cards.closed.map(f) },
    other: { open: g.other.open.map(f), closed: g.other.closed.map(f) },
  })),
});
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

  it("matches every word in any order, ignoring accents (042/FR-001)", () => {
    const list = mapCards(listOf("scrum"), (c) =>
      c.id === 28 ? { ...c, title: "Monitor the café machine" } : c,
    );
    expect(passing("scrum", { list, search: "cafe mon" })).toEqual([28]);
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

describe("applyFilters: the values present (FR-002, FR-020)", () => {
  it.each(SLUGS)("%s: only types and states some card has, counted", (slug) => {
    const r = applyFilters(input(slug));
    const cards = cardsOf(listOf(slug));
    expect(new Set(r.panel.groups.type.map((v) => v.value))).toEqual(
      new Set(cards.map((c) => c.type)),
    );
    expect(new Set(r.panel.groups.state.map((v) => v.value))).toEqual(
      new Set(cards.map(stateValueOf)),
    );
    const total = (vs: { count?: number }[]) => vs.reduce((n, v) => n + (v.count ?? 0), 0);
    expect(total(r.panel.groups.type)).toBe(cards.length);
    expect(total(r.panel.groups.state)).toBe(cards.length);
    expect(r.panel.groups.prStatus).toBeUndefined(); // no PR facts given
  });

  it("States come in workflow order (category, then process order), each with its category", () => {
    const r = applyFilters(input("scrum"));
    expect(r.panel.groups.state.map((v) => [v.value, v.category, v.count])).toEqual([
      ["New", "Proposed", 2],
      ["Committed", "InProgress", 2],
      ["Done", "Completed", 1],
    ]);
  });

  it("a state the process does not list is one value, last: State not in the process", () => {
    const r = applyFilters(input("agile-custom"));
    const last = r.panel.groups.state.at(-1)!;
    expect(last.label).toBe("State not in the process");
    expect(last.category).toBe("Unknown");
    expect(last.value).toBe(STATE_NOT_IN_PROCESS);
    expect(r.panel.groups.state.filter((v) => v.category === "Unknown")).toHaveLength(1);
    // Hiding it hides the unlisted state's card only.
    const hidden = passing("agile-custom", { filters: hide({ hiddenStates: [last.value] }) });
    expect(hidden).not.toContain(52);
    expect(hidden).toContain(51);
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

describe("applyFilters: what the chips draw from (T011)", () => {
  it.each(SLUGS)(
    "%s: Type values carry the process's icon and colour, States its colour",
    (slug) => {
      const process = processModelOf(slug);
      const r = applyFilters(input(slug));
      for (const v of r.panel.groups.type) {
        const t = process.types.find((x) => x.name.toLowerCase() === v.value.toLowerCase());
        // The process's icon id as is; none given means no `icon` key, never a made-up one.
        expect(v.icon, v.value).toBe(t?.icon || undefined);
        expect("icon" in v).toBe(Boolean(t?.icon));
      }
      const card = (name: string) => cardsOf(listOf(slug)).find((c) => stateValueOf(c) === name)!;
      for (const v of r.panel.groups.state.filter((x) => x.category !== "Unknown")) {
        const c = card(v.value);
        const st = process.types
          .find((t) => t.name.toLowerCase() === c.type.toLowerCase())
          ?.states.find((x) => x.name.toLowerCase() === c.state.toLowerCase());
        const want = st?.color ? (st.color.startsWith("#") ? st.color : `#${st.color}`) : undefined;
        expect(v.color, v.value).toBe(want);
      }
    },
  );

  it("a type whose process entry has no icon gets none", () => {
    const process = processModelOf("scrum");
    const bare = {
      ...process,
      types: process.types.map((t) => {
        const { icon: _icon, ...rest } = t;
        return rest;
      }),
    };
    const r = applyFilters({ ...input("scrum"), process: bare });
    expect(r.panel.groups.type.length).toBeGreaterThan(0);
    expect(r.panel.groups.type.every((v) => !("icon" in v))).toBe(true);
  });
});

describe("applyFilters: hiding values", () => {
  it("CMMI: hiding a state removes its cards, and the badge reads 1", () => {
    const r = applyFilters(input("cmmi", { filters: hide({ hiddenStates: ["Proposed"] }) }));
    expect([...r.passing].sort((a, b) => a - b)).toEqual([36, 43, 44]);
    expect(r.panel.hiddenInUse).toBe(1);
    expect(r.hiddenByFilters).toBe(2);
    expect(r.panel.groups.state.find((v) => v.value === "Proposed")?.hidden).toBe(true);
  });

  it("state names are matched without case", () => {
    expect(passing("cmmi", { filters: hide({ hiddenStates: ["proposed"] }) })).toEqual([
      36, 43, 44,
    ]);
  });

  it("hiding a type", () => {
    expect(passing("scrum", { filters: hide({ hiddenTypes: ["Bug"] }) })).toEqual([24, 28, 31]);
  });

  it("a card assigned to someone else, listed for my rows, goes with their type", () => {
    // Scrum #24 becomes someone else's: it is listed for my task rows inside it.
    const list = mapCards(listOf("scrum"), (c) =>
      c.id === 24
        ? { ...c, notAssignedToMe: true, rows: c.rows.map((r) => ({ ...r, mine: true })) }
        : c,
    );
    const rowType = cardsOf(list).find((c) => c.id === 24)!.rows[0]!.type;
    const r = applyFilters({ ...input("scrum"), list, filters: hide({ hiddenTypes: [rowType] }) });
    expect(r.passing.has(24)).toBe(false);
    expect(r.panel.groups.type.find((v) => v.value === rowType)?.hidden).toBe(true);
    // My own card stays, whatever the type of its rows.
    const mine = applyFilters(input("scrum", { filters: hide({ hiddenTypes: [rowType] }) }));
    expect(mine.passing.has(24)).toBe(true);
  });

  it("the badge counts only hidden values some card has (Edge Cases)", () => {
    const r = applyFilters(
      input("basic", {
        filters: hide({ hiddenStates: ["Resolved", "To Do"], hiddenTypes: ["Gone"] }),
      }),
    );
    expect(r.panel.hiddenInUse).toBe(1);
    expect(r.panel.filters.hiddenStates).toEqual(["Resolved", "To Do"]); // kept for later
  });

  it("a search and filters together; hiddenByFilters counts only what the filters hide", () => {
    const r = applyFilters(
      input("cmmi", { search: "4", filters: hide({ hiddenStates: ["Proposed"] }) }),
    );
    expect([...r.passing].sort((a, b) => a - b)).toEqual([43, 44]);
    expect(r.hiddenByFilters).toBe(2); // #40 and #41 match the search, the filter hides them
  });

  it("the search applies first: a card the search drops is not counted as hidden", () => {
    const r = applyFilters(
      input("cmmi", { search: "36", filters: hide({ hiddenStates: ["Proposed"] }) }),
    );
    expect([...r.passing]).toEqual([36]);
    expect(r.hiddenByFilters).toBe(0);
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
  it("a card being worked on skips every filter but Type, and the search stays", () => {
    const f = hide({ hiddenStates: ["Proposed"] });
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
    const f = hide({ hiddenStates: ["Proposed"], hiddenTypes: ["Requirement"] });
    expect(passing("cmmi", { filters: f, search: "zzz", revealId: 40 })).toEqual([40]);
  });
});

describe("applyFilters: team rule alerts (025 FR-004)", () => {
  const f = hide({ hiddenStates: ["Proposed"] });
  const alerts = (extra: { alwaysShow?: boolean; only?: boolean } = {}) => ({
    ids: new Set([40, 44]),
    alwaysShow: false,
    only: false,
    ...extra,
  });

  it("without the input there is no banner", () => {
    expect(applyFilters(input("cmmi", { filters: f })).alertsBanner).toBeUndefined();
  });

  it("counts the items to fix and those the filters hide", () => {
    const r = applyFilters(input("cmmi", { filters: f, alerts: alerts() }));
    expect(r.alertsBanner).toEqual({ shown: 2, hidden: r.hiddenIds.has(40) ? 1 : 0 });
    expect(r.hiddenIds.has(40)).toBe(true);
  });

  it("alwaysShow lets an item with alerts through every filter but Type", () => {
    const r = applyFilters(input("cmmi", { filters: f, alerts: alerts({ alwaysShow: true }) }));
    expect(r.passing.has(40)).toBe(true);
    expect(r.alertsBanner).toEqual({ shown: 2, hidden: 0 });
    const typeHidden = applyFilters(
      input("cmmi", {
        filters: hide({ hiddenTypes: ["Requirement"] }),
        alerts: alerts({ alwaysShow: true }),
      }),
    );
    expect(typeHidden.passing.has(40)).toBe(false);
  });

  it("Show only these lists only the alerts, whatever the other filters hide; the search stays", () => {
    const r = applyFilters(input("cmmi", { filters: f, alerts: alerts({ only: true }) }));
    expect([...r.passing].sort((a, b) => a - b)).toEqual([40, 44]);
    expect(r.alertsBanner).toEqual({ shown: 2, hidden: 0 });
    expect(r.hiddenByFilters).toBe(0);
    expect(
      applyFilters(input("cmmi", { search: "zzz", alerts: alerts({ only: true }) })).passing.size,
    ).toBe(0);
  });

  it("keeps the banner with Show only these on and nothing to fix", () => {
    const r = applyFilters(
      input("cmmi", { alerts: { ids: new Set(), alwaysShow: false, only: true } }),
    );
    expect(r.alertsBanner).toEqual({ shown: 0, hidden: 0 });
    expect(
      applyFilters(input("cmmi", { alerts: { ids: new Set(), alwaysShow: false, only: false } }))
        .alertsBanner,
    ).toBeUndefined();
  });
});

describe("applyFilters: pull request status", () => {
  it("with a status per card, the PR group lists the statuses present in 018's order, No PR last", () => {
    const r = applyFilters(
      input("cmmi", {
        prStatusOf: (c) => (c.id === 36 ? "ready" : c.id === 40 ? "draft" : "none"),
        filters: hide({ hiddenPrStatuses: ["none"] }),
      }),
    );
    expect(r.panel.groups.prStatus?.map((v) => [v.value, v.label, v.hidden, v.count])).toEqual([
      ["draft", "Draft", false, 1],
      ["ready", "Ready to merge", false, 1],
      ["none", "No PR", true, 3],
    ]);
    expect([...r.passing].sort((a, b) => a - b)).toEqual([36, 40]);
  });

  it("a card whose pull request is not known is in no value and never hidden by it", () => {
    const r = applyFilters(
      input("cmmi", {
        prStatusOf: (c) => (c.id === 36 ? undefined : "none"),
        filters: hide({ hiddenPrStatuses: ["none"] }),
      }),
    );
    expect([...r.passing]).toEqual([36]);
    expect(r.panel.groups.prStatus?.map((v) => v.value)).toEqual(["none"]);
  });

  it("cardPrStatus: the most pressing chip of the linked pull requests, none without one", () => {
    const facts = new Map(
      [
        pullRequest({ id: 1, isDraft: true }),
        pullRequest({ id: 2, statusId: "inReview" }),
        pullRequest({ id: 3, status: "abandoned" }),
      ].map((p) => [p.key.toLowerCase(), p] as const),
    );
    const refs = (...ids: number[]) => ({
      pullRequestRefs: ids.map((id) => ({ repoId: "repo-1", id })),
    });
    expect(cardPrStatus(refs(), facts)).toBe("none");
    expect(cardPrStatus(refs(1), facts)).toBe("draft");
    expect(cardPrStatus(refs(1, 2), facts)).toBe("inReview");
    expect(cardPrStatus(refs(3), facts)).toBeUndefined(); // abandoned: no chip
    expect(cardPrStatus(refs(99), facts)).toBeUndefined(); // no fact: nothing claimed
  });
});

describe("applyFilters: priority (only with the setting)", () => {
  const withPriority = (list: MyWorkList, values: Record<number, unknown>): MyWorkList => ({
    groups: list.groups.map((g) => {
      const map = (cs: WorkItemCard[]) =>
        cs.map((c) => ({ ...c, fields: { ...c.fields, "Example.Priority": values[c.id] } }));
      return {
        ...g,
        cards: { open: map(g.cards.open), closed: map(g.cards.closed) },
        other: { open: map(g.other.open), closed: map(g.other.closed) },
      };
    }),
  });
  const list = withPriority(listOf("scrum"), { 24: 2, 28: 1, 32: 2, 33: "High" });

  it("no setting: no group", () => {
    expect(applyFilters(input("scrum", { list })).panel.groups.priority).toEqual([]);
  });

  it("values from the items, numbers first, none last, counted", () => {
    const r = applyFilters(input("scrum", { list, priorityField: "Example.Priority" }));
    expect(r.panel.groups.priority.map((v) => [v.value, v.count])).toEqual([
      ["1", 1],
      ["2", 2],
      ["High", 1],
      ["none", 1],
    ]);
  });

  it("hiding a value, and none", () => {
    const f = (v: string) => hide({ hiddenPriorities: [v] });
    const field = "Example.Priority";
    expect(passing("scrum", { list, priorityField: field, filters: f("2") })).toEqual([28, 31, 33]);
    expect(passing("scrum", { list, priorityField: field, filters: f("none") })).toEqual([
      24, 28, 32, 33,
    ]);
  });
});

describe("applyFilters: waiting (only when a predecessor is known)", () => {
  it("Agile: a predecessor is known, the group has open and none", () => {
    const r = applyFilters(input("cmmi"));
    expect(r.panel.groups.waiting.map((v) => [v.value, v.count])).toEqual([
      ["open", 1],
      ["none", 4],
    ]);
  });

  it("no predecessor read on any card: no group", () => {
    expect(
      applyFilters(input("basic", { list: listOf("basic") })).panel.groups.waiting,
    ).not.toEqual([]); // Basic #2 waits on #3
    const none = mapCards(listOf("cmmi"), (c) => ({
      ...c,
      waitingFor: [],
      waitingOn: [],
      ...(c.deps ? { deps: { ...c.deps, predecessors: [] } } : {}),
    }));
    expect(applyFilters(input("cmmi", { list: none })).panel.groups.waiting).toEqual([]);
  });

  it("a card whose predecessors were not read is in neither value and never hidden", () => {
    const list = mapCards(listOf("cmmi"), (c) => (c.id === 40 ? { ...c, waitingUnknown: 1 } : c));
    const r = applyFilters(
      input("cmmi", { list, filters: hide({ hiddenWaiting: ["open", "none"] }) }),
    );
    expect([...r.passing]).toEqual([40]);
    expect(r.panel.groups.waiting.map((v) => v.count)).toEqual([1, 3]);
  });

  it("hiding open", () => {
    expect(passing("cmmi", { filters: hide({ hiddenWaiting: ["open"] }) })).not.toContain(36);
  });
});

describe("applyFilters: duplicates (only when a listed item is a duplicate)", () => {
  it("CMMI #41 duplicates #40: one value, counted, and hiding it hides #41 only", () => {
    const r = applyFilters(input("cmmi", { filters: hide({ hiddenDuplicates: ["duplicates"] }) }));
    expect(r.panel.groups.duplicates.map((v) => [v.value, v.count, v.hidden])).toEqual([
      ["duplicates", 1, true],
    ]);
    expect([...r.passing]).not.toContain(41);
    expect([...r.passing]).toContain(40);
  });

  it("no duplicate listed: no group", () => {
    expect(applyFilters(input("scrum")).panel.groups.duplicates).toEqual([]);
  });
});

describe("toggledFilter (port of the old toggle)", () => {
  it("hides a shown value, shows a hidden one, keeps the other groups", () => {
    const a = toggledFilter(NO_FILTERS, "state", "Active");
    expect(a.hiddenStates).toEqual(["Active"]);
    expect(toggledFilter(a, "state", "Active").hiddenStates).toEqual([]);
    expect(toggledFilter(a, "waiting", "open")).toEqual({
      ...a,
      hiddenWaiting: ["open"],
    });
    expect(toggledFilter(NO_FILTERS, "prStatus", "none").hiddenPrStatuses).toEqual(["none"]);
    expect(toggledFilter(NO_FILTERS, "priority", "1").hiddenPriorities).toEqual(["1"]);
    expect(toggledFilter(NO_FILTERS, "duplicates", "duplicates").hiddenDuplicates).toEqual([
      "duplicates",
    ]);
    expect(toggledFilter(NO_FILTERS, "type", "Bug").hiddenTypes).toEqual(["Bug"]);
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
          filters: hide({ hiddenStates: ["Proposed"] }),
        }),
      );
    const r = run(); // warm up
    // Best of several runs: the full suite runs files in parallel, and one
    // sample on a loaded machine measures the machine, not applyFilters.
    let best = Infinity;
    for (let i = 0; i < 5; i++) {
      const t = performance.now();
      run();
      best = Math.min(best, performance.now() - t);
    }
    expect(best).toBeLessThan(20);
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
