import { describe, expect, it } from "vitest";
import { projectAnswer, type ProjectSlug } from "../../../test/fixtures";
import type { Relation } from "./model";
import { parseRelations, targetId } from "./parseRelations";

interface Items {
  value: { id: number; relations?: Relation[] }[];
}
const links = (slug: ProjectSlug, id: number) =>
  parseRelations(
    projectAnswer<Items>(slug, "workitems.json").value.find((w) => w.id === id)!.relations,
  );

describe("parseRelations (005/FR-001, FR-002)", () => {
  it("Agile R1 (#12): parent, children, predecessor, related", () => {
    expect(links("agile", 12)).toMatchObject({
      parent: 11,
      children: [13, 14, 15, 21],
      predecessors: [16],
      related: [20],
    });
  });

  it("Agile R2 (#16): successor, duplicate, related across projects", () => {
    expect(links("agile", 16)).toMatchObject({
      successors: [12],
      duplicates: [17],
      related: [19, 59, 60],
    });
    expect(links("agile", 17).duplicateOf).toBe(16);
  });

  it.each([
    ["scrum", 24, 28, 23],
    ["cmmi", 36, 40, 35],
    ["basic", 2, 6, 1],
  ] as const)("%s R1 #%i: predecessor and parent", (slug, id, pred, parent) => {
    expect(links(slug, id)).toMatchObject({ predecessors: [pred], parent });
  });

  it("a malformed URL is ignored", () => {
    expect(targetId("https://x/_apis/wit/workItems/abc")).toBeUndefined();
    expect(parseRelations([{ rel: "System.LinkTypes.Related", url: "nonsense" }]).related).toEqual(
      [],
    );
  });

  it("no relations → empty links", () => {
    expect(parseRelations(undefined)).toEqual({
      children: [],
      predecessors: [],
      successors: [],
      related: [],
      duplicates: [],
      development: [],
    });
  });
});
