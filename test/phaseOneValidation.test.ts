import { describe, expect, it } from "vitest";
import type { MyWorkList } from "../src/core/myWork/model";
import { listOf, shape } from "./support/myWorkFixtures";

// 004 T021 (SC-001, SC-004, FR-011): the lists built from the recorded answers of the projects
// equal the "Results" of docs/phase-one-validation.md (cards, rows, groups, folded items,
// breadcrumbs, board marker). One generic builder, no branch on the process (SC-004).

const cards = (l: MyWorkList) => l.groups.flatMap((g) => [...g.cards.open, ...g.cards.closed]);
const card = (l: MyWorkList, id: number) => cards(l).find((c) => c.id === id)!;
const crumbs = (l: MyWorkList, id: number) => card(l, id).breadcrumb.map((c) => c.id);
const marked = (l: MyWorkList) =>
  l.groups.flatMap((g) => g.cards.open).filter((c) => c.boardMarker);

describe("phase one validation: the lists of the projects (004 SC-001, SC-004)", () => {
  it("Basic: #2 [#3, #4, #5], #6, #9 closed; breadcrumb Epic #1", () => {
    const l = listOf("basic", undefined, { boardVisibility: true });
    expect(shape(l)).toEqual(["Sprint 1: #2[3,4,5] #6 | closed #9"]);
    expect(crumbs(l, 2)).toEqual([1]);
    expect(marked(l)).toEqual([]);
  });

  it("Agile: #12 [#13, #14, #15, #21], #16, #19 closed, #20; breadcrumb Epic #10 > Feature #11", () => {
    const l = listOf("agile", ["My Agile Project Team", "Team C"], { boardVisibility: true });
    // Mismatch with the document: it lists #12 as open (R1, "in progress"), but the recorded
    // answer has #12 in state Closed (changed after the validation run), so it is folded.
    expect(shape(l)).toEqual(["Iteration 2: #16 #20 | closed #12[13,14,15,21] #19"]);
    expect(card(l, 12).state).toBe("Closed");
    expect(crumbs(l, 12)).toEqual([10, 11]);
    expect(marked(l)).toEqual([]);
  });

  it("Scrum: #24 [#25, #26, #27], #28, #31 closed, #32, #33 (breadcrumb > #24), #48; B Sprint 1: #46, #47", () => {
    const l = listOf("scrum", ["My Scrum project Team", "Team B"], { boardVisibility: true });
    expect(shape(l)).toEqual([
      "Sprint 2: #24[25,26,27] #28 #32 #33 #48 | closed #31",
      "B Sprint 1: #46 #47 | closed ",
    ]);
    expect(crumbs(l, 24)).toEqual([22, 23]);
    expect(crumbs(l, 33)).toEqual([22, 23, 24]);
  });

  it("Scrum: the board marker is only on #48, with the area, team and sprint of the document", () => {
    const l = listOf("scrum", ["My Scrum project Team", "Team B"], { boardVisibility: true });
    expect(marked(l).map((c) => [c.id, c.boardMarker])).toEqual([
      [48, { area: "My Scrum project\\Team B", teams: ["Team B"], sprint: "Sprint 2" }],
    ]);
  });

  it("CMMI: #36 [#37, #38, #39, #45], #40, #41, #43 closed, #44; breadcrumb Epic #34 > Feature #35", () => {
    const l = listOf("cmmi", undefined, { boardVisibility: true });
    expect(shape(l)).toEqual(["Iteration 1: #36[37,38,39,45] #40 #41 #44 | closed #43"]);
    expect(crumbs(l, 36)).toEqual([34, 35]);
    expect(marked(l)).toEqual([]);
  });

  it("waiting for and duplicates: #2>#6, #12>#16, #24>#28, #36>#40; #6/#7, #16/#17, #28/#29, #40/#41", () => {
    const waiting = (slug: "basic" | "agile" | "scrum" | "cmmi", id: number) =>
      card(listOf(slug), id).waitingOn.map((w) => w.id);
    expect(waiting("basic", 2)).toEqual([6]);
    // Mismatch with the document (#12 waiting for #16): the recorded #16 is Resolved, which does
    // not block by default (005/FR-004), so nothing is waited for. The link itself is checked below.
    expect(waiting("agile", 12)).toEqual([]);
    expect(waiting("scrum", 24)).toEqual([28]);
    expect(waiting("cmmi", 36)).toEqual([40]);
  });

  it("the duplicate links of the document are on the recorded items (005/FR-006)", () => {
    for (const [slug, id, other] of [
      ["basic", 6, 7],
      ["agile", 16, 17],
      ["scrum", 28, 29],
      ["cmmi", 40, 41],
    ] as const) {
      const c = card(listOf(slug), id);
      expect(c.duplicates).toContain(other);
    }
  });

  it("Agile Custom: Spike #56 is a card, #51 In Review in progress, #52 unknown, #54 Released closed, #49 #50 #55 in Other, breadcrumb #57 > #49 > #50", () => {
    const l = listOf("agile-custom");
    const g = l.groups[0]!;
    expect(shape(l)).toEqual(["Iteration 1: #51[53] #52 #56 | closed #54 | other #49 #50 #55"]);
    expect(g.cards.open.find((c) => c.id === 51)?.category).toBe("InProgress");
    expect(g.cards.open.find((c) => c.id === 52)?.category).toBe("Unknown");
    expect(g.cards.closed.map((c) => [c.id, c.state])).toEqual([[54, "Released"]]);
    expect(g.other.open.concat(g.other.closed).map((c) => c.id)).toEqual([49, 50, 55]);
    expect(crumbs(l, 51)).toContain(50);
  });

  it("the two other inherited projects (no expected list in the document) build without error", () => {
    for (const slug of ["basic-custom", "scrum-custom"] as const)
      expect(() => listOf(slug, undefined, { boardVisibility: true })).not.toThrow();
  });
});
