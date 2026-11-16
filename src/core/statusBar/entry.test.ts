import { describe, expect, it } from "vitest";
import type { ProjectSlug } from "../../../test/fixtures";
import { buildEntry } from "./entry";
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
