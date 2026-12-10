import { describe, expect, it } from "vitest";
import { groupCurrentSprints } from "../sprints/group";
import { listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import { teamOf } from "../../../test/support/teamFixtures";
import type { ProjectSlug } from "../../../test/fixtures";
import { teamColour } from "../cards/teamInitials";
import { buildTeamPalette, parseTeamColors, teamPaint } from "../cards/teamColors";
import { teamOf as cardTeam } from "../cards/workItemCard";
import { buildViewModel, cardModel, dateRange, type ViewModelInput } from "./viewModel";

const clock = (ms: number) => new Date(ms).toISOString().slice(11, 16);
const ready = {
  kind: "ready" as const,
  connection: { org: "example-org", project: "My Scrum project" },
};

function input(
  slug: ProjectSlug,
  today: string,
  extra: Partial<ViewModelInput> = {},
): ViewModelInput {
  const list = listOf(slug);
  const groups = groupCurrentSprints([teamOf(slug)]);
  return {
    connection: ready,
    list: {
      kind: "ready",
      data: {
        list,
        groups,
        process: processModelOf(slug),
        loadedAt: Date.UTC(2026, 10, 14, 14, 20),
      },
    },
    today,
    clock,
    ...extra,
  };
}

describe("buildViewModel (004 T012)", () => {
  it("lists a sprint's open cards in progress first, then proposed, no sections, then the closed fold (018 FR-001)", () => {
    const vm = buildViewModel(input("scrum", "2026-11-14"));
    const g = vm.groups[0]!;
    expect(g).not.toHaveProperty("sections");
    const rank = ["InProgress", "Proposed", "Resolved", "Unknown"];
    const ranks = g.cards.map((c) => rank.indexOf(c.state.category));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(new Set(ranks).size).toBeGreaterThan(1);
    expect(g.cards.map((c) => c.id)).toEqual(expect.arrayContaining([24]));
    expect(
      g.closed.every((c) => c.state.category === "Completed" || c.state.category === "Removed"),
    ).toBe(true);
  });

  it("cards.ungrouped: every sprint's cards in one group, ordered as one sprint's", () => {
    const base = input("scrum", "2026-11-14");
    if (base.list.kind !== "ready") throw new Error("ready expected");
    const g = base.list.data.list.groups[0]!;
    // The list is [24 Committed, 28 New, 32 Committed, 33 New, 48 New]: 32, 33, 48 go to the first
    // sprint, 24 and 28 to the second.
    const split = [
      { ...g, cards: { open: g.cards.open.slice(2), closed: [] } },
      {
        ...g,
        sprint: { ...g.sprint, name: "Next", path: `${g.sprint.path} next` },
        cards: { open: g.cards.open.slice(0, 2), closed: g.cards.closed },
      },
    ];
    const two: ViewModelInput = {
      ...base,
      list: { ...base.list, data: { ...base.list.data, list: { groups: split } } },
    };
    expect(buildViewModel(two).groups.length).toBeGreaterThan(1);
    const vm = buildViewModel({ ...two, ungrouped: true });
    expect(vm.groups.map((x) => x.key)).toEqual(["all"]);
    // In progress before proposed across sprints; equal cards keep the sprints' order.
    expect(vm.groups[0]!.cards.map((c) => c.id)).toEqual([32, 24, 33, 48, 28]);
    expect(vm.groups[0]!.closed.map((c) => c.id)).toEqual(g.cards.closed.map((c) => c.id));
  });

  it("019 FR-001: the order follows the category, the state's place in the process, then the priority field", () => {
    const withPriority = (values: Record<number, number>): ViewModelInput => {
      const base = input("scrum", "2026-11-14", { priorityField: "Example.Priority" });
      if (base.list.kind !== "ready") throw new Error("ready expected");
      const mapCards = (cs: (typeof base.list.data.list.groups)[number]["cards"]["open"]) =>
        cs.map((c) => ({ ...c, fields: { ...c.fields, "Example.Priority": values[c.id] } }));
      const groups = base.list.data.list.groups.map((g) => ({
        ...g,
        cards: { ...g.cards, open: mapCards(g.cards.open) },
      }));
      return {
        ...base,
        list: { ...base.list, data: { ...base.list.data, list: { groups } } },
      };
    };
    const open = (vm: ViewModelInput) => buildViewModel(vm).groups[0]!.cards.map((c) => c.id);
    // #28, #33 and #48 are not started, in one state: the list order, then the priority field
    // (numbers ascending, no value last).
    const plain = open(input("scrum", "2026-11-14"));
    expect(plain).toEqual([24, 32, 28, 33, 48]);
    expect(open(withPriority({ 33: 3, 48: 1 }))).toEqual([24, 32, 48, 33, 28]);
    // Without the setting the field plays no part.
    const off = withPriority({ 33: 3, 48: 1 });
    expect(open({ ...off, priorityField: "" })).toEqual(plain);
  });

  it("a waiting card carries its open predecessors for the tooltip, and its revision (FR-019, FR-021)", () => {
    const card = buildViewModel(input("scrum", "2026-11-14")).groups[0]!.cards.find(
      (c) => c.id === 24,
    )!;
    expect(card.predecessors).toEqual([
      {
        id: 28,
        title: "[scrum] Store cards securely",
        state: expect.objectContaining({ name: "New", category: "Proposed" }),
      },
    ]);
    expect(typeof card.rev).toBe("number");
  });

  it("036/FR-016: unsettled, the waiting marker and predecessors are left out and the model says so", () => {
    const card = (settled?: boolean) => {
      const vm = buildViewModel(
        input("scrum", "2026-11-14", settled === undefined ? {} : { settled }),
      );
      return { vm, card: vm.groups[0]!.cards.find((c) => c.id === 24)! };
    };
    expect(card().card.predecessors).toBeDefined();
    expect(card(true).vm.settled).toBeUndefined();
    const quiet = card(false);
    expect(quiet.vm.settled).toBe(false);
    expect(quiet.card.predecessors).toBeUndefined();
    expect(quiet.card.markers?.some((m) => m.kind === "waiting") ?? false).toBe(false);
  });

  it("uses the process's names, colours and icons, with # added", () => {
    const card = buildViewModel(input("scrum", "2026-11-14")).groups[0]!.cards.find(
      (c) => c.id === 24,
    )!;
    expect(card.type).toEqual({
      name: "Product Backlog Item",
      color: "#0098C7",
      icon: "icon_list",
    });
    expect(card.state.name).toBe("Committed");
    expect(card.state.color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("marks my tasks as 'You', others by name, unassigned with no assignee", () => {
    const card = buildViewModel(input("scrum", "2026-11-14")).groups[0]!.cards.find(
      (c) => c.id === 24,
    )!;
    const who = card.tasks!.map((t) => t.assignee);
    expect(who).toContain("You");
    expect(who).toContain(undefined);
  });

  it("carries the assignee's key next to the name, none when the identity has none (016)", () => {
    const list = listOf("scrum");
    const base = list.groups.flatMap((g) => g.cards.open).find((c) => c.rows.length >= 2)!;
    const row = base.rows[0]!;
    const card = cardModel(
      {
        ...base,
        notAssignedToMe: true,
        assignee: { displayName: "Ana", personKey: "aad.one" },
        rows: [
          { ...row, mine: false, assignee: { displayName: "Ana", personKey: "aad.one" } },
          { ...row, mine: false, assignee: { displayName: "Ana", personKey: "aad.two" } },
          { ...row, mine: false, assignee: { displayName: "Ana" } },
          { ...row, mine: true, assignee: { displayName: "Me", personKey: "aad.me" } },
        ],
      },
      processModelOf("scrum"),
    );
    expect(card.personKey).toBe("aad.one");
    expect(card.tasks!.map((t) => [t.assignee, t.personKey])).toEqual([
      ["Ana", "aad.one"],
      ["Ana", "aad.two"],
      ["Ana", undefined],
      ["You", undefined],
    ]);
  });

  it("says an ended sprint ended, with the next start, and a running one its days left", () => {
    const ended = buildViewModel(input("scrum", "2026-11-14")).groups[0]!.header;
    expect(ended.badge).toBe("Ended 13 Nov");
    expect(ended.subtitle).toBeUndefined();
    const running = buildViewModel(input("agile", "2026-11-16")).groups[0]!.header;
    expect(running.badgeTone).toBe("accent");
    expect(running.badge).toMatch(/^\d+ days left$|^Last day$/);
  });

  describe("sprint header lane data (031 T001)", () => {
    /** The first group, its sprint dates and teams replaced. */
    function lane(
      today: string,
      patch: { start?: string; finish?: string; teams?: string[] },
      extra: Partial<ViewModelInput> = {},
    ) {
      const base = input("scrum", today, extra);
      const data = (base.list as Extract<ViewModelInput["list"], { kind: "ready" }>).data;
      const g = data.list.groups[0]!;
      const { start: _s, finish: _f, ...sprint } = g.sprint;
      const next = {
        ...g,
        sprint: {
          ...sprint,
          ...(patch.start ? { start: patch.start } : {}),
          ...(patch.finish ? { finish: patch.finish } : {}),
        },
        teams: (patch.teams ?? g.teams.map((t) => t.name)).map((name, i) => ({
          id: `t${i}`,
          name,
        })),
      };
      const list = { ...data.list, groups: [next, ...data.list.groups.slice(1)] };
      return buildViewModel({
        ...base,
        list: { kind: "ready", data: { ...data, list } },
      }).groups[0]!.header;
    }
    const dated = { start: "2026-11-11", finish: "2026-11-24" };

    it("a running, upcoming and ended sprint, and one without dates", () => {
      expect(lane("2026-11-14", dated).status).toBe("running");
      expect(lane("2026-11-01", dated).status).toBe("upcoming");
      expect(lane("2026-12-01", dated).status).toBe("ended");
      expect(lane("2026-11-14", {}).status).toBe("noDates");
    });

    it("dates and the tooltip text; none without dates", () => {
      const h = lane("2026-11-14", dated);
      expect(h.dates).toBe("11–24 Nov");
      expect(h.datesFull).toBe("Wed 11 Nov – Tue 24 Nov 2026");
      expect(h.subtitle).toBeUndefined();
      const none = lane("2026-11-14", {});
      expect(none.dates).toBeUndefined();
      expect(none.datesFull).toBeUndefined();
      expect(none.badge).toBe("No dates");
    });

    it("a sprint shared by two teams lists both, the first one first", () => {
      const h = lane("2026-11-14", dated);
      expect(h.teams).toHaveLength(1);
      const shared = lane("2026-11-14", { ...dated, teams: ["Team B", "Team A"] });
      expect(shared.teams!.map((t) => t.name)).toEqual(["Team B", "Team A"]);
      expect(shared.teams![0]!.colour).toBe(teamColour("Team B"));
    });

    it("one palette gives a team the same colour in a lane, a card badge and a timeline row", () => {
      const followed = ["Automation Apps", "Interface Apps", "Measurement Apps", "Platform"];
      const palette = buildTeamPalette(followed, parseTeamColors(undefined));
      const h = lane(
        "2026-11-14",
        { ...dated, teams: ["Measurement Apps"] },
        { teamColors: palette },
      );
      const laneColour = h.teams![0]!.colour;
      expect(laneColour).toBe(cardTeam("Measurement Apps", followed, palette)!.colour);
      expect(laneColour).toBe(teamPaint("Measurement Apps", palette).colour); // the page's timeline rows
      expect(teamPaint("Interface Apps", palette).colour).not.toBe(laneColour); // they collide by hash alone
    });

    it("the user's colour overrides the palette pick, matched without case", () => {
      const colors = buildTeamPalette([], parseTeamColors({ "team a": "#AABBCC" }));
      const h = lane(
        "2026-11-14",
        { ...dated, teams: ["Team A", "Team B"] },
        { teamColors: colors },
      );
      expect(h.teams![0]).toEqual({
        name: "Team A",
        colour: teamColour("Team A"),
        override: "#aabbcc",
      });
      expect(h.teams![1]!.override).toBeUndefined();
    });
  });

  it("shows banners: throttled wins over stale (006 story 2)", () => {
    const base = input("scrum", "2026-11-14");
    const stale = {
      ...base,
      list: {
        ...(base.list as Extract<ViewModelInput["list"], { kind: "ready" }>),
        stale: { since: 0, message: "x" },
      },
    };
    expect(buildViewModel(stale).banner).toMatchObject({
      kind: "stale",
      text: "Last refreshed 14:20. Trying again.",
      command: "romeo-azdo.refresh",
    });
    expect(
      buildViewModel({ ...stale, throttledUntil: Date.UTC(2026, 10, 14, 14, 32) }).banner,
    ).toMatchObject({ kind: "throttled", text: "Refreshing again at 14:32." });
  });

  it("covers every connection state of 001 with a view state and its commands", () => {
    const vs = (connection: ViewModelInput["connection"]) =>
      buildViewModel({ connection, list: { kind: "idle" }, today: "2026-11-14", clock }).viewState!;
    expect(vs({ kind: "loading" }).kind).toBe("loading");
    expect(vs({ kind: "noProject" }).actions?.map((a) => a.command)).toEqual([
      "romeo-azdo.chooseProject",
      "romeo-azdo.openSettings",
    ]);
    expect(vs({ kind: "signIn", org: "example-org" }).actions?.[0]?.command).toBe(
      "romeo-azdo.signIn",
    );
    expect(vs({ kind: "patRefused", org: "example-org" }).kind).toBe("patRefused");
    expect(vs({ kind: "identityNotAccepted", org: "example-org" }).title).toBe(
      "example-org doesn't know this account yet",
    );
    expect(vs({ kind: "projectNotFound", org: "example-org", project: "P" }).kind).toBe(
      "projectNotFound",
    );
    expect(vs({ kind: "offline", org: "example-org" }).kind).toBe("offline");
    expect(vs({ kind: "error", org: "example-org", message: "TF1." }).text).toBe(
      "TF1. The next refresh tries again.",
    );
  });

  it("covers no team and no sprint", () => {
    const vm = (list: ViewModelInput["list"]) =>
      buildViewModel({ connection: ready, list, today: "2026-11-14", clock }).viewState!;
    expect(vm({ kind: "noTeam", project: "P" }).actions?.[0]?.command).toBe(
      "romeo-azdo.chooseTeams",
    );
    expect(vm({ kind: "noSprint", teams: ["A", "B"] }).text).toContain("A, B");
  });

  it("is plain data (posted to the page)", () => {
    const vm = buildViewModel(input("agile-custom", "2026-11-14"));
    expect(JSON.parse(JSON.stringify(vm))).toEqual(vm);
  });

  it("formats date ranges", () => {
    expect(dateRange("2026-11-09", "2026-11-20")).toBe("9–20 Nov");
    expect(dateRange("2026-10-28", "2026-11-08")).toBe("28 Oct–8 Nov");
    expect(dateRange("2026-12-29", "2027-01-09")).toBe("29 Dec 2026–9 Jan 2027");
  });
});
