import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS, cardSettingsAnswer, detailsFixture } from "../../../test/fixtures";
import { detailsInputsOf } from "../../../test/support/detailsFixtures";
import { known } from "../sidebar/inputs";
import { typeInfo } from "../process/processModel";
import type { DetailsInputs, FieldMeta } from "./inputs";
import { DEFAULT_DETAILS_SETTINGS } from "./inputs";
import { buildHeader, designLinks } from "./header";

const withFields = (i: DetailsInputs, fields: Record<string, unknown>): DetailsInputs => ({
  ...i,
  item: { ...i.item!, fields: { ...i.item!.fields, ...fields } },
});
const head = (i: DetailsInputs) => buildHeader(i.item!, i);
const settings = (hosts: string[]) => ({
  ...DEFAULT_DETAILS_SETTINGS,
  designLinkHosts: hosts,
});

describe("buildHeader (012/FR-002)", () => {
  it.each(PROJECT_SLUGS.filter((s) => !s.endsWith("custom")))(
    "%s: parent breadcrumb, type marker from 002, id and title",
    (slug) => {
      const id = { basic: 3, agile: 13, scrum: 25, cmmi: 37 }[slug as "basic"]!;
      const i = detailsInputsOf(slug, id);
      const h = head(i);
      const info = typeInfo(i.process!, i.item!.type)!;
      expect(h.id).toBe(id);
      expect(h.title).toBe(String(i.item!.fields["System.Title"]));
      expect(h.type).toMatchObject({
        name: info.name,
        color: `#${info.color}`,
      });
      const parent = i.linked.find((l) => l.id === i.item!.fields["System.Parent"])!;
      expect(h.breadcrumb).toHaveLength(1);
      expect(h.breadcrumb[0]).toMatchObject({
        id: parent.id,
        title: parent.title,
      });
      expect(h.breadcrumb[0]!.type.name).toBe(parent.type);
    },
  );

  it("no breadcrumb with no parent or an unreadable one", () => {
    expect(head(detailsInputsOf("agile", 18)).breadcrumb).toEqual([]);
    const i = detailsInputsOf("agile", 13);
    expect(head({ ...i, linked: i.linked.filter((l) => l.id !== 12) }).breadcrumb).toEqual([]);
  });

  describe("breadcrumb of every ancestor (FR-002)", () => {
    const li = (id: number, parent?: number) => ({
      id,
      type: "Feature",
      state: "New",
      title: `T${id}`,
      ...(parent !== undefined ? { parent } : {}),
    });
    const base = () => withFields(detailsInputsOf("agile", 13), { "System.Parent": 12 });

    it("the top first, from the parent in linked and the others in ancestors", () => {
      const i = base();
      const h = head({
        ...i,
        linked: [li(12, 7)],
        ancestors: [li(7, 3), li(3)],
      });
      expect(h.breadcrumb.map((c) => c.id)).toEqual([3, 7, 12]);
      expect(h.breadcrumb[0]).toMatchObject({
        title: "T3",
        type: { name: "Feature" },
      });
    });

    it("stops silently at an ancestor that could not be read", () => {
      const i = base();
      const h = head({ ...i, linked: [li(12, 7)], ancestors: [li(3)] });
      expect(h.breadcrumb.map((c) => c.id)).toEqual([12]);
    });

    it("stops on a cycle", () => {
      const i = base();
      const h = head({ ...i, linked: [li(12, 7)], ancestors: [li(7, 12)] });
      expect(h.breadcrumb.map((c) => c.id)).toEqual([7, 12]);
    });
  });

  it("area and iteration: last segment and full path", () => {
    const i = withFields(detailsInputsOf("agile", 12), {
      "System.AreaPath": "Proj\\Team A\\Web",
      "System.IterationPath": "Proj\\Release 1\\Sprint 4",
    });
    expect(head(i)).toMatchObject({
      area: { name: "Web", path: "Proj\\Team A\\Web" },
      iteration: {
        name: "Sprint 4",
        path: "Proj\\Release 1\\Sprint 4",
        current: false,
      },
    });
    const noPaths = withFields(i, {
      "System.AreaPath": "",
      "System.IterationPath": undefined,
    });
    const h = head(noPaths);
    expect(h.area).toBeUndefined();
    expect(h.iteration).toBeUndefined();
    expect(head(withFields(i, { "System.AreaPath": "Proj" })).area).toEqual({
      name: "Proj",
      path: "Proj",
    });
  });

  it("badges: the card's fields for the type in card order, skipping the header's own and empty ones", () => {
    const i = detailsInputsOf("agile", 12);
    const d = detailsFixture("agile");
    const answer = cardSettingsAnswer<{
      cards: Record<string, { fieldIdentifier: string }[]>;
    }>("agile", d.teamSlug, "Microsoft.RequirementCategory") as {
      cards: Record<string, { fieldIdentifier: string }[]>;
    };
    const refs = Object.values(answer.cards)[0]!.map((f) => f.fieldIdentifier);
    const meta: FieldMeta[] = [
      {
        referenceName: "Microsoft.VSTS.Scheduling.StoryPoints",
        name: "Story Points",
        type: "double",
      },
    ];
    const withPoints = withFields(i, {
      "Microsoft.VSTS.Scheduling.StoryPoints": 8,
    });
    const h = head({
      ...withPoints,
      fieldMeta: meta,
      cardSettings: known(refs, "now"),
    });
    expect(h.badges).toEqual([{ label: "Story Points", value: "8" }]);
    // The same list without a value: no badge.
    expect(head({ ...i, cardSettings: known(refs, "now") }).badges).toEqual([]);
  });

  it("badges follow the card order", () => {
    const i = withFields(detailsInputsOf("agile", 12), {
      A: "a",
      B: "b",
      "System.State": "x",
    });
    expect(
      head({
        ...i,
        cardSettings: known(["B", "System.State", "A", "System.Id"], "n"),
      }).badges.map((b) => b.value),
    ).toEqual(["b", "a"]);
  });

  it("no card settings: no badges, tags only", () => {
    const i = withFields(detailsInputsOf("agile", 12), {
      "System.Tags": "one; two",
      A: "a",
    });
    expect(head(i)).toMatchObject({ badges: [], tags: ["one", "two"] });
    expect(head({ ...i, cardSettings: { status: "unknown" } }).badges).toEqual([]);
  });

  it("iteration is current when it is 003's current sprint", () => {
    const i = detailsInputsOf("agile", 12);
    const path = "My Agile Project\\Sprint 1";
    const w = withFields(i, { "System.IterationPath": path });
    const sprints = [{ id: "s", name: "Sprint 1", path, timeFrame: "current" as const }];
    expect(head({ ...w, sprints }).iteration).toEqual({
      name: "Sprint 1",
      path,
      current: true,
    });
    expect(
      head({ ...w, sprints: [{ ...sprints[0]!, timeFrame: "past" }] }).iteration?.current,
    ).toBe(false);
    expect(head(w).iteration).toEqual({
      name: "Sprint 1",
      path,
      current: false,
    });
  });

  it("assignee with the key of the identity, none without a descriptor", () => {
    const i = withFields(detailsInputsOf("agile", 12), {
      "System.AssignedTo": {
        displayName: "Ana",
        imageUrl: "https://x/y.png",
        descriptor: "aad.ana",
      },
    });
    expect(head(i).assignee).toEqual({
      name: "Ana",
      personKey: "aad.ana",
    });
    expect(
      head(
        withFields(detailsInputsOf("agile", 12), {
          "System.AssignedTo": { displayName: "Ana", imageUrl: "https://x/y.png" },
        }),
      ).assignee,
    ).toEqual({ name: "Ana" });
    expect(
      head(
        withFields(detailsInputsOf("agile", 12), {
          "System.AssignedTo": undefined,
        }),
      ).assignee,
    ).toBeUndefined();
  });

  it("design links come from the description", () => {
    const i = withFields(detailsInputsOf("agile", 12), {
      "System.Description": '<div><a href="https://www.figma.com/file/1">Mockup</a></div>',
    });
    expect(head({ ...i, settings: settings(["figma.com"]) }).designLinks).toEqual([
      { label: "Mockup", url: "https://www.figma.com/file/1" },
    ]);
  });
});

describe("designLinks (FR-003)", () => {
  const a = (url: string, text: string) => `<a href="${url}">${text}</a>`;

  it("an entry matches itself and its subdomains, not a look-alike", () => {
    const html = [
      a("https://figma.com/a", "A"),
      a("https://www.figma.com/b", "B"),
      a("https://embed.figma.com/c", "C"),
      a("https://notfigma.com/d", "D"),
      a("https://figma.com.evil.io/e", "E"),
    ].join(" ");
    expect(designLinks(html, ["figma.com"]).map((l) => l.label)).toEqual(["A", "B", "C"]);
  });

  it("is labelled by its text (tags inside, entities decoded), deduplicated", () => {
    const html =
      a("https://figma.com/a", "<b>Home</b> &amp; away") + a("https://figma.com/a", "again");
    expect(designLinks(html, ["figma.com"])).toEqual([
      { label: "Home & away", url: "https://figma.com/a" },
    ]);
  });

  it("an empty text falls back to the host; several hosts; other schemes ignored", () => {
    const html = a("https://miro.com/x", "") + a("javascript:figma.com", "x") + a("/relative", "r");
    expect(designLinks(html, ["figma.com", "miro.com"])).toEqual([
      { label: "miro.com", url: "https://miro.com/x" },
    ]);
  });

  it("copes with single quotes, an unclosed link and a stray <", () => {
    const html = "1 < 2 <a class='x' href='https://figma.com/q'>Open";
    expect(designLinks(html, ["figma.com"])).toEqual([
      { label: "Open", url: "https://figma.com/q" },
    ]);
  });

  it("no description or no host: none", () => {
    expect(designLinks("", ["figma.com"])).toEqual([]);
    expect(designLinks(a("https://figma.com", "x"), [])).toEqual([]);
  });
});
