// oxlint-disable unicorn/no-thenable -- `then` is the name of the dependency end (plan Data)
import { describe, expect, it } from "vitest";
import {
  addEdit,
  checkLinkEnds,
  checkNewLink,
  closesCycle,
  convertEdit,
  describeEdit,
  isLate,
  linkChoices,
  linkEditOps,
  linkMenuContext,
  linkOffers,
  menuEntries,
  orderedPair,
  parseLinkMenuTarget,
  receiver,
  relationsAfter,
  editEnds,
  removeEdit,
  reverseEdit,
  type LinkItem,
  type LinkKind,
  type LinkMenuTarget,
} from "./linkEdits";
import { buildPlannerModel } from "./model";
import { plannerFixture } from "./plannerFixture";

const item = (
  id: number,
  from: number | undefined,
  to: number | undefined,
  extra: Partial<LinkItem> = {},
): LinkItem => ({
  id,
  title: `Title ${String(id)}`,
  level: "requirement",
  open: true,
  predecessorIds: [],
  successorIds: [],
  ...(from === undefined ? {} : { from }),
  ...(to === undefined ? {} : { to }),
  ...extra,
});

// #10 in days 0-14, #11 in 14-28 (10 before 11), #12 no sprint, #13 in 0-14, #20 in -14-0 (an earlier sprint)
const items: LinkItem[] = [
  item(10, 0, 14, { successorIds: [11] }),
  item(11, 14, 28, { predecessorIds: [10] }),
  item(12, undefined, undefined),
  item(13, 0, 14),
  item(20, -14, 0),
  item(30, 0, 21, { level: "card" }),
];

const dep = (first: number, then: number): LinkKind => ({ kind: "dependency", first, then });
const related = (a: number, b: number): LinkKind => ({ kind: "related", a, b });
const duplicate = (d: number, of: number): LinkKind => ({ kind: "duplicate", duplicate: d, of });

describe("the kinds of the link card (FR-003)", () => {
  it("five kinds; a dependency is late when its first item's sprint ends after the second's starts", () => {
    const offers = linkOffers(items, 13, 20);
    expect(offers.map((o) => o.link)).toEqual([
      dep(13, 20),
      dep(20, 13),
      related(13, 20),
      duplicate(13, 20),
      duplicate(20, 13),
    ]);
    expect(offers.map((o) => o.late === true)).toEqual([true, false, false, false, false]);
    expect(offers.every((o) => o.off === undefined)).toBe(true);
  });

  it("late counts days across cadences, not columns: a 3-week sprint against a 2-week one", () => {
    const three = item(40, 0, 21);
    const two = item(41, 14, 28);
    // overlapping sprints are "same", not late; a first item ending after the second starts without overlap is impossible
    expect(linkOffers([three, two], 40, 41)[0]?.late).toBeUndefined();
    const after = item(42, 21, 35);
    expect(linkOffers([three, after], 42, 40)[0]?.late).toBe(true);
    expect(linkOffers([three, after], 40, 42)[0]?.late).toBeUndefined();
  });

  it("no days, no judgement; a done first item is never late", () => {
    expect(linkOffers(items, 12, 10)[0]?.late).toBeUndefined();
    const done = [item(1, 20, 30, { open: false }), item(2, 0, 10)];
    expect(linkOffers(done, 1, 2)[0]?.late).toBeUndefined();
  });

  it("off: already there, in either end that holds it", () => {
    const offers = linkOffers(items, 10, 11);
    expect(offers[0]).toEqual({ link: dep(10, 11), off: "already" });
    expect(offers[1]).toEqual({ link: dep(11, 10), off: "cycle" });
    const withRelated = [item(1, 0, 1, { relatedIds: [2] }), item(2, 0, 1)];
    expect(linkOffers(withRelated, 1, 2)[2]?.off).toBe("already");
    expect(linkOffers(withRelated, 2, 1)[2]?.off).toBe("already");
    const withDuplicate = [
      item(1, 0, 1, { duplicateIds: [2] }),
      item(2, 0, 1, { duplicateIds: [1] }),
    ];
    expect(
      linkOffers(withDuplicate, 1, 2)
        .slice(3)
        .map((o) => o.off),
    ).toEqual(["already", "already"]);
  });

  it("a related link of the pair does not turn a dependency off: it becomes a conversion", () => {
    const withRelated = [item(1, 0, 1, { relatedIds: [2] }), item(2, 0, 1)];
    expect(linkOffers(withRelated, 1, 2)[0]?.off).toBeUndefined();
  });

  it("a longer cycle on the loaded links: A before B before C, then C before A", () => {
    const chain = [
      item(1, 0, 1, { successorIds: [2] }),
      item(2, 0, 1, { predecessorIds: [1], successorIds: [3] }),
      item(3, 0, 1, { predecessorIds: [2] }),
    ];
    expect(closesCycle(chain, 3, 1)).toBe(true);
    expect(closesCycle(chain, 1, 3)).toBe(false);
    expect(linkOffers(chain, 3, 1)[0]?.off).toBe("cycle");
    expect(linkOffers(chain, 1, 3)[0]?.off).toBeUndefined();
  });
});

describe("checks the host does again (FR-003)", () => {
  it("itself, not a card of the plan, not a number", () => {
    expect(checkLinkEnds(items, 10, 10)).toMatchObject({ ok: false });
    expect(checkLinkEnds(items, 10, 30)).toMatchObject({ ok: false });
    expect(checkLinkEnds(items, 10, 999)).toMatchObject({ ok: false });
    expect(checkLinkEnds(items, 10, Number.NaN)).toMatchObject({ ok: false });
    expect(checkLinkEnds(items, 10, 13)).toEqual({ ok: true });
  });

  it("already there and cycle", () => {
    expect(checkNewLink(items, dep(10, 11))).toEqual({
      ok: false,
      reason: "That link is already there.",
    });
    expect(checkNewLink(items, dep(11, 10))).toMatchObject({ ok: false });
    expect(checkNewLink(items, dep(13, 10))).toEqual({ ok: true });
    expect(checkNewLink(items, related(13, 10))).toEqual({ ok: true });
    expect(checkNewLink(items, duplicate(13, 10))).toEqual({ ok: true });
  });
});

describe("direction (FR-005)", () => {
  it("the item of the sprint that starts earlier comes first, whichever was given first", () => {
    expect(orderedPair(items, 11, 10)).toEqual([10, 11]);
    expect(orderedPair(items, 10, 11)).toEqual([10, 11]);
    expect(orderedPair(items, 10, 20)).toEqual([20, 10]);
  });

  it("the same start, one without a sprint, or an unknown id: the order given", () => {
    expect(orderedPair(items, 13, 10)).toEqual([13, 10]);
    expect(orderedPair(items, 12, 10)).toEqual([12, 10]);
    expect(orderedPair(items, 10, 12)).toEqual([10, 12]);
    expect(orderedPair(items, 12, 999)).toEqual([12, 999]);
  });
});

describe("the menu of a link", () => {
  const target: LinkMenuTarget = { line: "related", a: 10, b: 20, drawn: [10, 20] };

  it("round-trips through data-vscode-context and refuses what is no link", () => {
    const context = linkMenuContext(target, true);
    expect(context).toMatchObject({
      plannerLink: "related",
      linkFrom: 10,
      linkTo: 20,
      planEditing: true,
    });
    expect(parseLinkMenuTarget(context)).toEqual(target);
    expect(parseLinkMenuTarget({ plannerLink: "", linkA: 0, linkB: 0 })).toBeUndefined();
    expect(parseLinkMenuTarget(undefined)).toBeUndefined();
  });

  it("the entries per line", () => {
    expect(menuEntries(target)).toEqual(["dependency", "duplicate"]);
    expect(menuEntries({ ...target, line: "dependency" })).toEqual(["related", "duplicate"]);
  });

  it("Related → dependency: the earlier sprint first", () => {
    const choices = linkChoices(items, target, "dependency");
    expect(choices.map((c) => [c.label, c.link])).toEqual([
      ["#20 first, then #10", dep(20, 10)],
      ["#10 first, then #20", dep(10, 20)],
    ]);
    expect(choices[0]?.detail).toBe("#20 Title 20  →  #10 Title 10");
  });

  it("a duplicate either way, a dependency keeping its drawn order first", () => {
    const line: LinkMenuTarget = { line: "dependency", a: 10, b: 11, drawn: [10, 11] };
    expect(linkChoices(items, line, "duplicate").map((c) => [c.label, c.link])).toEqual([
      ["#10 is a duplicate of #11", duplicate(10, 11)],
      ["#11 is a duplicate of #10", duplicate(11, 10)],
    ]);
  });
});

const BASE = "https://dev.azure.com/org/proj/_apis/wit/workItems";
const url = (id: number): string => `${BASE}/${String(id)}`;
const itemUrl = url;
const fresh = (relations: { rel: string; id: number }[], rev = 77) => ({
  rev,
  relations: [
    { rel: "System.LinkTypes.Hierarchy-Reverse", url: url(900) },
    ...relations.map((r) => ({ rel: r.rel, url: url(r.id) })),
  ],
});
const PRED = "System.LinkTypes.Dependency-Reverse";
const SUCC = "System.LinkTypes.Dependency-Forward";
const REL = "System.LinkTypes.Related";
const DUP_OF = "System.LinkTypes.Duplicate-Reverse";
const DUPS = "System.LinkTypes.Duplicate-Forward";

describe("the patch of an edit after a fresh read (FR-006)", () => {
  it("a new dependency: test /rev and one add on the second item (Dependency-Reverse to the first)", () => {
    const edit = addEdit(dep(10, 11));
    expect(edit).toEqual({ patched: 11, add: dep(10, 11) });
    expect(linkEditOps(edit, fresh([]), itemUrl)).toEqual({
      ops: [
        { op: "test", path: "/rev", value: 77 },
        { op: "add", path: "/relations/-", value: { rel: PRED, url: url(10) } },
      ],
    });
  });

  it("a new Related link on the second, a new duplicate on the duplicate", () => {
    expect(linkEditOps(addEdit(related(10, 11)), fresh([]), itemUrl)).toMatchObject({
      ops: [{}, { value: { rel: REL, url: url(10) } }],
    });
    expect(receiver(duplicate(13, 10))).toBe(13);
    expect(linkEditOps(addEdit(duplicate(13, 10)), fresh([]), itemUrl)).toMatchObject({
      ops: [{}, { value: { rel: DUP_OF, url: url(10) } }],
    });
  });

  it("a conversion: remove by the FRESH index, then add at the end, in one patch", () => {
    const edit = convertEdit(related(10, 11), dep(10, 11));
    expect(edit.patched).toBe(11);
    expect(linkEditOps(edit, fresh([{ rel: REL, id: 10 }]), itemUrl)).toEqual({
      ops: [
        { op: "test", path: "/rev", value: 77 },
        { op: "remove", path: "/relations/1" },
        { op: "add", path: "/relations/-", value: { rel: PRED, url: url(10) } },
      ],
    });
  });

  it("converted across items: a Related drawn 11→10 made 'first #11, then #10' still removes on the item that holds it", () => {
    // the new end (Dependency-Reverse) is on #10; Azure DevOps lists the Related on both, so the remove is on #10 too
    const edit = convertEdit(related(10, 11), dep(11, 10));
    expect(edit.patched).toBe(10);
    expect(linkEditOps(edit, fresh([{ rel: REL, id: 11 }]), itemUrl)).toMatchObject({
      ops: [{}, { op: "remove", path: "/relations/1" }, { value: { rel: PRED, url: url(11) } }],
    });
  });

  it("a delete on the item holding the link, either end: successor or predecessor relation", () => {
    expect(
      linkEditOps(removeEdit(dep(10, 11), 11), fresh([{ rel: PRED, id: 10 }]), itemUrl),
    ).toEqual({
      ops: [
        { op: "test", path: "/rev", value: 77 },
        { op: "remove", path: "/relations/1" },
      ],
    });
    expect(
      linkEditOps(removeEdit(dep(10, 11), 10), fresh([{ rel: SUCC, id: 11 }]), itemUrl),
    ).toMatchObject({
      ops: [{}, { op: "remove", path: "/relations/1" }],
    });
  });

  it("a duplicate seen from the original is Duplicate-Forward", () => {
    expect(
      linkEditOps(removeEdit(duplicate(13, 10), 10), fresh([{ rel: DUPS, id: 13 }]), itemUrl),
    ).toMatchObject({
      ops: [{}, { op: "remove", path: "/relations/1" }],
    });
  });

  it("says so, and writes nothing, when the link is gone, is there already, or is not this item's", () => {
    expect(linkEditOps(removeEdit(dep(10, 11), 11), fresh([]), itemUrl)).toEqual({
      error: "#11 has no such link any more: refresh the plan.",
    });
    expect(linkEditOps(addEdit(dep(10, 11)), fresh([{ rel: PRED, id: 10 }]), itemUrl)).toEqual({
      error: "#11 already has that link to #10.",
    });
    expect(linkEditOps({ patched: 99, add: dep(10, 11) }, fresh([]), itemUrl)).toMatchObject({
      error: expect.any(String),
    });
  });

  it("the undo is the opposite edit, resolved on a fresh read where the index moved", () => {
    const edit = convertEdit(related(10, 11), dep(10, 11));
    const undo = reverseEdit(edit);
    expect(undo).toEqual({ patched: 11, remove: dep(10, 11), add: related(10, 11) });
    expect(
      linkEditOps(
        undo,
        fresh(
          [
            { rel: PRED, id: 10 },
            { rel: REL, id: 5 },
          ],
          78,
        ),
        itemUrl,
      ),
    ).toEqual({
      ops: [
        { op: "test", path: "/rev", value: 78 },
        { op: "remove", path: "/relations/1" },
        { op: "add", path: "/relations/-", value: { rel: REL, url: url(10) } },
      ],
    });
    expect(reverseEdit(addEdit(dep(10, 11)))).toEqual({ patched: 11, remove: dep(10, 11) });
    expect(reverseEdit(removeEdit(dep(10, 11), 11))).toEqual({ patched: 11, add: dep(10, 11) });
  });

  it("describes the edit for Changes", () => {
    expect(describeEdit(addEdit(dep(10, 11)))).toBe("Linked #10 → #11");
    expect(describeEdit(convertEdit(related(10, 11), dep(10, 11)))).toBe(
      "Changed #10 ↔ #11 to #10 → #11",
    );
    expect(describeEdit(removeEdit(duplicate(13, 10), 13))).toBe(
      "Removed #13 is a duplicate of #10",
    );
  });
});

describe("the four processes' fixtures", () => {
  const releases = [
    ["scrum", "My Scrum project"],
    ["agile", "My Agile Project"],
    ["basic", "My basic project"],
    ["cmmi", "My CMMI project"],
  ] as const;

  for (const [slug, path] of releases) {
    it(`${slug}: every dependency of the plan is "already there", its reverse a cycle, and the checks agree`, () => {
      const model = buildPlannerModel(plannerFixture(slug, { kind: "node", path }));
      const links = model.items.flatMap((i) =>
        i.predecessorIds.map((first) => ({ first, then: i.id })),
      );
      const cards = model.items.filter((i) => i.level === "requirement" || i.level === "bug");
      expect(cards.length).toBeGreaterThan(1);
      for (const { first, then } of links) {
        const ends = checkLinkEnds(model.items, first, then);
        if (!ends.ok) continue;
        const offers = linkOffers(model.items, first, then);
        expect(offers[0]?.off).toBe("already");
        expect(offers[1]?.off).toBe("cycle");
      }
      const [a, b] = cards;
      if (a && b) expect(linkOffers(model.items, a.id, b.id)).toHaveLength(5);
    });
  }
});

describe("the relations after an edit (034, model in place)", () => {
  const rels = (...r: [string, number][]) => r.map(([rel, id]) => ({ rel, url: url(id) }));
  it("adds the opposite end on each item and removes the old one (the first match)", () => {
    const edit = convertEdit(related(10, 11), dep(10, 11));
    expect(editEnds(edit)).toEqual([10, 11]);
    expect(relationsAfter(rels([REL, 10], [REL, 12]), 11, edit, itemUrl)).toEqual(
      rels([REL, 12], [PRED, 10]),
    );
    expect(relationsAfter(rels([REL, 11]), 10, edit, itemUrl)).toEqual(rels([SUCC, 11]));
  });
  it("leaves another item's relations alone", () => {
    expect(relationsAfter(rels([REL, 5]), 99, addEdit(dep(10, 11)), itemUrl)).toEqual(
      rels([REL, 5]),
    );
  });
});

describe("isLate with an item on the release iteration (060 FR-013)", () => {
  it("is never late", () => {
    const base = {
      level: "requirement" as const,
      open: true,
      predecessorIds: [],
      successorIds: [],
    };
    const sprint = { ...base, id: 1, from: 200, to: 210 };
    const whole = { ...base, id: 2, from: 0, to: 100, wholeRelease: true as const };
    expect(isLate(sprint, whole)).toBe(false);
    expect(isLate(whole, { ...sprint, from: 10, to: 20 })).toBe(false);
  });
});
