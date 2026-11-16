import { describe, expect, it } from "vitest";
import type { ProjectSlug } from "../../../test/fixtures";
import { buildEntry } from "./entry";
import type { RemoteItem } from "./inputs";
import { inputsOf, link } from "./testing";

describe("buildEntry, one item (011 T011)", () => {
  it.each(["basic", "agile", "scrum", "cmmi"] as ProjectSlug[])(
    "%s: icon, id and colour of the item",
    (slug) => {
      const i = inputsOf(slug, "work", (cards) => link(cards[0], "work"));
      const e = buildEntry(i)!;
      const id = i.cards![0]!.id;
      expect(e.text).toMatch(new RegExp(`^\\$\\([a-z-]+\\) #${id}$`));
      expect(e.color).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(e.branch).toBe("work");
      expect(e.accessibilityLabel).toBe(`Items of branch work: #${id}`);
    },
  );

  it("idAndTitle puts the title after the id, cut at 40 characters", () => {
    const i = inputsOf("agile", "16-x", (cards) => {
      cards.find((c) => c.id === 16)!.title = "A".repeat(60);
    });
    i.settings.label = "idAndTitle";
    const e = buildEntry(i)!;
    expect(e.text.endsWith(` #16 ${"A".repeat(39)}…`)).toBe(true);
    i.cards!.find((c) => c.id === 16)!.title = "Short";
    expect(buildEntry(i)!.text.endsWith(" #16 Short")).toBe(true);
  });

  it("the tooltip lists type, assignee, title, state and the distance (FR-007)", () => {
    const e = buildEntry(inputsOf("agile", "16-x"))!;
    expect(e.tooltip.lines).toEqual([
      expect.objectContaining({
        id: 16,
        typeName: expect.any(String),
        title: expect.any(String),
        state: expect.any(String),
        assignee: "User 1",
        distance: "current sprint",
      }),
    ]);
    expect(e.tooltip.branch).toBeUndefined();
  });

  it("the distance reads from the sprints at `today`", () => {
    expect(
      buildEntry(inputsOf("agile", "16-x", undefined, "2026-11-05"))!.tooltip.lines[0]!.distance,
    ).toBe("starts in 4 days");
    expect(
      buildEntry(inputsOf("agile", "16-x", undefined, "2026-11-25"))!.tooltip.lines[0]!.distance,
    ).toBe("ended 5 days ago");
  });

  it("no eye and no owner for an item of mine", () => {
    const e = buildEntry(inputsOf("agile", "16-x"))!;
    expect(e.text).not.toContain("eye");
    expect(e.owner).toBeUndefined();
  });

  it("nothing without a connection, a ready list, a branch or an item (FR-012)", () => {
    const ok = inputsOf("agile", "16-x");
    expect(buildEntry({ ...ok, connected: false })).toBeUndefined();
    expect(buildEntry({ ...ok, cards: undefined })).toBeUndefined();
    expect(buildEntry({ ...ok, branch: null })).toBeUndefined();
    expect(buildEntry(inputsOf("agile", "main"))).toBeUndefined();
  });
});

describe("buildEntry, several items (011 T018, SC-003)", () => {
  const SLUGS: ProjectSlug[] = ["basic", "agile", "scrum", "cmmi"];
  const sprint = (name: string, start: string, finish: string) => ({
    id: name,
    name,
    path: `P\\${name}`,
    start,
    finish,
  });
  // Today is 2026-11-12: Now is current; Soon starts in 4 days; Past ended 5 days ago; Far starts in 20.
  const SPRINTS = [
    sprint("Now", "2026-11-09", "2026-11-20"),
    sprint("Soon", "2026-11-16", "2026-11-27"),
    sprint("Past", "2026-10-26", "2026-11-07"),
    sprint("Far", "2026-12-02", "2026-12-13"),
  ];

  /** Every card of the project on one branch, the first four on the sprints above, the rest on none. */
  function many(slug: ProjectSlug, name = "work") {
    const i = inputsOf(slug, name, (cards) =>
      cards.forEach((c, n) => {
        link(c, name);
        c.iterationPath = ["P\\Far", "P\\Now", "P\\Past", "P\\Soon"][n] ?? "P\\Elsewhere";
        c.level = "requirement"; // no parent logic here
      }),
    );
    i.sprints = SPRINTS;
    return i;
  }

  it.each(SLUGS)(
    "%s: current first, then by distance, future before past, then no sprint",
    (slug) => {
      const i = many(slug);
      const e = buildEntry(i)!;
      const rank = (path: string) =>
        ["P\\Now", "P\\Soon", "P\\Past", "P\\Far", "P\\Elsewhere"].indexOf(path);
      const paths = e.items.map((x) => x.iterationPath);
      expect(paths.map(rank)).toEqual(paths.map(rank).sort((a, b) => a - b));
      expect(paths[0]).toBe("P\\Now");
      expect(e.items).toHaveLength(i.cards!.length);
    },
  );

  it("future before past at equal distance", () => {
    const i = many("agile");
    i.sprints = [sprint("A", "2026-11-17", "2026-11-18"), sprint("B", "2026-11-05", "2026-11-07")];
    i.cards![0]!.iterationPath = "P\\B"; // ended 5 days ago
    i.cards![1]!.iterationPath = "P\\A"; // starts in 5 days
    const first = buildEntry(i)!
      .items.slice(0, 2)
      .map((x) => x.iterationPath);
    expect(first).toEqual(["P\\A", "P\\B"]);
  });

  it("in one sprint, the item named in the branch first, then the lower id", () => {
    const i = inputsOf("agile", "20-x", (cards) => {
      cards.forEach((c) => link(c, "20-x"));
      cards.forEach((c) => (c.level = "requirement"));
    });
    expect(buildEntry(i)!.items.map((x) => x.id)).toEqual([20, 12, 16, 19]);
  });

  it("maxItems 3 over 5 items shows 3 then +2; only the first has its title", () => {
    const i = many("scrum"); // 6 cards
    i.settings = { label: "idAndTitle", maxItems: 3 };
    const e = buildEntry(i)!;
    const per = e.text.split(" #").length - 1;
    expect(per).toBe(3);
    expect(e.shown).toBe(3);
    expect(e.text.endsWith(` +${i.cards!.length - 3}`)).toBe(true);
    expect((e.text.match(/\$\(/g) ?? []).length).toBe(3);
    const titled = e.text.replace(/\$\([a-z-]+\) #\d+/g, "").replace(/ \+\d+$/, "");
    expect(titled.trim()).toBe(e.items[0]!.title.slice(0, 40).trim());
  });

  it("maxItems larger than the items shows them all, no +N", () => {
    const i = many("agile");
    i.settings = { label: "id", maxItems: 9 };
    expect(buildEntry(i)!.text).not.toContain("+");
  });

  it("the colour is the first item's; items keeps all in order for the pick list", () => {
    const e = buildEntry(many("basic"))!;
    expect(e.color).toBe(e.items[0]!.color);
    expect(e.items.map((x) => x.id)).toHaveLength(3);
  });
});

describe("buildEntry, a colleague's items (011 T025, FR-009)", () => {
  const colleague = (over: Partial<RemoteItem> = {}): RemoteItem => ({
    id: 16,
    title: "Pay",
    state: "Active",
    type: "User Story",
    assignee: { id: "u2", displayName: "User 2" },
    iterationPath: "My Agile Project\\Iteration 2",
    inPr: true,
    branchLinks: [],
    ...over,
  });
  const remoteInputs = (items: RemoteItem[], creator?: string) => {
    const i = inputsOf("agile", "feat", (cards) => cards.splice(0, cards.length));
    i.remote = { items, ...(creator ? { creator } : {}) };
    i.meId = "me";
    return i;
  };

  it("the eye, the item and the branch creator after the dot", () => {
    const e = buildEntry(remoteInputs([colleague()], "User 9"))!;
    expect(e.text).toMatch(/^\$\(eye\) \$\([a-z-]+\) #16 · User 9$/);
    expect(e.owner).toBe("User 9");
    expect(e.tooltip.branch).toBe("feat");
  });

  it("a branch not on the server: the assignee is the owner", () => {
    const e = buildEntry(remoteInputs([colleague()]))!;
    expect(e.text.endsWith(" · User 2")).toBe(true);
  });

  it("an unassigned item has no eye and no name", () => {
    const e = buildEntry(remoteInputs([colleague({ assignee: undefined })], "User 9"))!;
    expect(e.text).toMatch(/^\$\([a-z-]+\) #16$/);
    expect(e.owner).toBeUndefined();
  });

  it("an item of mine on the branch has no eye even when read remotely", () => {
    const e = buildEntry(
      remoteInputs([colleague({ assignee: { id: "me", displayName: "Me" } })], "User 9"),
    )!;
    expect(e.text).not.toContain("eye");
  });

  it("a listed card not assigned to me: the creator from 007's refs, else the assignee; no branch in the tooltip", () => {
    const base = inputsOf("agile", "16-x", (cards) => {
      cards.find((c) => c.id === 16)!.notAssignedToMe = true;
    });
    expect(buildEntry({ ...base, creatorOf: "User 9" })!.text.endsWith(" · User 9")).toBe(true);
    const e = buildEntry(base)!;
    expect(e.text).toMatch(/^\$\(eye\) .* · User 1$/);
    expect(e.tooltip.branch).toBeUndefined();
  });

  it("with several shown items the eye is single and the owner once", () => {
    const e = buildEntry(remoteInputs([colleague(), colleague({ id: 17 })], "User 9"))!;
    expect((e.text.match(/\$\(eye\)/g) ?? []).length).toBe(1);
    expect((e.text.match(/User 9/g) ?? []).length).toBe(1);
  });
});
