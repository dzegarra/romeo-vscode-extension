import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS } from "../../../test/fixtures";
import { detailsInputsOf, itemsOf } from "../../../test/support/detailsFixtures";
import { typeInfo } from "../process/processModel";
import { stateInfo } from "../process/stateCategory";
import { buildChildren } from "./children";

const rows = (slug: Parameters<typeof detailsInputsOf>[0], id: number) => {
  const i = detailsInputsOf(slug, id);
  return buildChildren(i.item!, i);
};

describe("buildChildren, children mode (012)", () => {
  it.each(PROJECT_SLUGS.filter((s) => !s.endsWith("custom")))(
    "%s: the child links, in id order, with type, title and state colour",
    (slug) => {
      for (const w of itemsOf(slug)) {
        const i = detailsInputsOf(slug, w.id);
        const m = buildChildren(i.item!, i);
        const expected = (w.relations ?? [])
          .filter((r) => r.rel === "System.LinkTypes.Hierarchy-Forward")
          .map((r) => Number(r.url.split("/").pop()))
          .filter((id) => itemsOf(slug).some((x) => x.id === id))
          .sort((a, b) => a - b);
        expect(m.mode).toBe("children");
        expect(m.rows.map((r) => r.id)).toEqual(expected);
        for (const r of m.rows) {
          const c = i.linked.find((l) => l.id === r.id)!;
          expect(r).toMatchObject({
            type: c.type,
            title: c.title,
            state: c.state,
          });
          const color = stateInfo(i.process!, c.type, c.state)?.color;
          expect(r.stateColor).toBe(color ? `#${color}` : undefined);
          expect(r.category).toBe(stateInfo(i.process!, c.type, c.state)?.category);
          const t = typeInfo(i.process!, c.type);
          expect(r.typeColor).toBe(t?.color ? `#${t.color.replace(/^#/, "")}` : undefined);
          expect(r.typeIcon).toBe(t?.icon || undefined);
        }
      }
    },
  );

  it("an Epic lists its children of the next level", () => {
    for (const [slug, epic, nextType] of [
      ["basic", 1, "Issue"],
      ["agile", 10, "Feature"],
      ["scrum", 22, "Feature"],
      ["cmmi", 34, "Feature"],
    ] as const) {
      const m = rows(slug, epic);
      expect(m.rows.length).toBeGreaterThan(0);
      expect(m.rows.every((r) => r.type === nextType)).toBe(true);
    }
  });

  it("unreadable children are left out silently", () => {
    const i = detailsInputsOf("agile", 12);
    const m = buildChildren(i.item!, {
      ...i,
      linked: i.linked.filter((l) => l.id !== 13),
    });
    expect(m.rows.map((r) => r.id)).toEqual([14, 15, 21]);
  });

  it("assignee is the display name", () => {
    const i = detailsInputsOf("agile", 12);
    i.linked.find((l) => l.id === 15)!.assignee = { displayName: "Ana" };
    expect(buildChildren(i.item!, i).rows.find((r) => r.id === 15)?.assignee).toBe("Ana");
  });

  it("no children, no rows", () => {
    expect(rows("agile", 18).rows).toEqual([]);
  });
});
