import { describe, expect, it } from "vitest";
import { processModelOf, teamBacklogOf } from "../../../test/support/processFixtures";
import { buildLevels } from "./levels";
import {
  partCandidates,
  readCandidates,
  readFamily,
  suggestPart,
  titleStem,
  type FamilyContext,
  type PartCandidate,
} from "./releaseFamily";
import {
  inReleaseShown,
  releaseFixture,
  releaseShown,
  releaseTeams,
  releaseTree,
  TARGET_PATH,
} from "./releaseFixture";

const context = (slug: Parameters<typeof releaseFixture>[0]): FamilyContext => ({
  process: processModelOf(slug),
  levels: buildLevels(teamBacklogOf(slug)),
  teams: releaseTeams,
  release: releaseShown,
  tree: releaseTree,
  inRelease: inReleaseShown,
});

describe.each(["basic", "agile", "scrum", "cmmi"] as const)("readFamily (%s)", (slug) => {
  const fixture = releaseFixture(slug);

  it("classifies the family by level and state category, without Removed work", () => {
    expect(readFamily(fixture.items, context(slug))).toEqual(fixture.family);
  });

  it("suggests the related part, else the one with the same title", () => {
    const byId = new Map(fixture.family.map((i) => [i.id, i]));
    const group = byId.get(100);
    if (group) expect(suggestPart(group, fixture.candidates)).toEqual({ kind: "one", id: 900 });
    expect(suggestPart(byId.get(110)!, fixture.candidates)).toEqual({ kind: "one", id: 910 });
    expect(suggestPart(byId.get(120)!, fixture.candidates)).toEqual({ kind: "none" });
  });
});

describe("readFamily edges", () => {
  const ctx = context("scrum");
  const [group, card] = releaseFixture("scrum").items;

  it("counts an unknown state as started and marks what left the release", () => {
    const item = {
      ...card!,
      fields: { ...card!.fields, "System.State": "?", "System.IterationPath": TARGET_PATH },
    };
    expect(readFamily([item], ctx)[0]).toMatchObject({ work: "started", inRelease: false });
  });

  it("leaves out types on no planner level", () => {
    const item = { ...group!, fields: { ...group!.fields, "System.WorkItemType": "?" } };
    expect(readFamily([item], ctx)).toEqual([]);
  });

  it("keeps a bug under a card as a bug when bugs behave as tasks", () => {
    const levels = buildLevels({ ...teamBacklogOf("scrum"), bugPlacement: "tasks" });
    const family = readFamily(releaseFixture("scrum").items, { ...ctx, levels });
    expect(family.find((i) => i.id === 123)?.level).toBe("bug");
  });

  it("reads candidates without Removed ones", () => {
    const { items } = releaseFixture("scrum");
    const removed = items.find((i) => i.id === 116)!;
    const done = items.find((i) => i.id === 115)!;
    expect(readCandidates([removed, done], ctx)).toEqual([
      {
        id: 115,
        type: done.fields["System.WorkItemType"],
        title: "List cards",
        teamValue: "Shop\\Web",
        finished: true,
      },
    ]);
  });
});

describe("suggestPart", () => {
  const original = { id: 1, type: "T", title: "Saved  cards [R1]", teamValue: "A", related: [5] };
  const candidate = (id: number, over: Partial<PartCandidate> = {}): PartCandidate => ({
    id,
    type: "T",
    title: "saved cards",
    teamValue: "a",
    finished: false,
    ...over,
  });

  it("prefers a Related link over the title", () => {
    const linked = candidate(5, { title: "Other" });
    expect(suggestPart(original, [candidate(2), linked])).toEqual({ kind: "one", id: 5 });
  });

  it("skips itself, other types, other teams and finished ones", () => {
    const others = [
      candidate(1),
      candidate(2, { type: "U" }),
      candidate(3, { teamValue: "B" }),
      candidate(5, { finished: true }),
    ];
    expect(suggestPart(original, others)).toEqual({ kind: "none" });
    expect(partCandidates(original, others).map((c) => c.id)).toEqual([3, 5]);
  });

  it("suggests none on a tie", () => {
    expect(suggestPart(original, [candidate(2), candidate(3)])).toEqual({
      kind: "several",
      ids: [2, 3],
    });
  });

  it("ignores one tag, at the start or the end", () => {
    expect(titleStem("[R2]  Saved Cards")).toBe("saved cards");
    expect(titleStem("Saved cards [R2]")).toBe("saved cards");
    expect(titleStem("[a] Saved cards [b]")).toBe("saved cards [b]");
    expect(titleStem("Saved [a] cards")).toBe("saved [a] cards");
    expect(titleStem("[a]")).toBe("[a]");
  });
});
