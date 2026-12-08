import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { processModelOf } from "../../../test/support/processFixtures";
import { STATE_CATEGORIES } from "../process/model";
import { requiredFirst, toneOf, type PrChipState, type WorkItemCardModel } from "./models";

describe("card models", () => {
  it("the tone: your move first, then done, then in flight", () => {
    expect(toneOf({ yourMove: true, category: "Completed", inFlight: true })).toBe("amber");
    expect(toneOf({ yourMove: false, category: "Completed", inFlight: false })).toBe("green");
    expect(toneOf({ yourMove: false, category: "InProgress", inFlight: true })).toBe("blue");
    expect(toneOf({ yourMove: false, category: "Proposed", inFlight: false })).toBe("neutral");
  });

  it("required reviewers first, each group in order", () => {
    const list = [
      { n: 1, required: false },
      { n: 2, required: true },
      { n: 3, required: false },
      { n: 4, required: true },
    ];
    expect(requiredFirst(list).map((r) => r.n)).toEqual([2, 4, 1, 3]);
  });

  it("a card model carries level and type name, fold rows with chips and a your-move flag", () => {
    const chips: PrChipState[] = ["draft", "inReview", "ciFailed", "ready", "completed"];
    const card: WorkItemCardModel = {
      key: "1",
      workItem: 1,
      tone: "neutral",
      level: "requirement",
      type: processModelOf("agile").types[0]!.name,
      id: "1",
      title: "Item",
      state: "s",
      category: "InProgress",
      yourMove: false,
      here: false,
      tags: [],
      blockers: [],
      fold: [
        {
          kind: "task",
          id: 2,
          title: "Task",
          category: "InProgress",
          prs: chips.map((chip, i) => ({
            id: i,
            repoId: "r",
            chip,
            open: true,
            draft: false,
            workItems: [],
          })),
        },
      ],
      itemTrack: { prs: [], open: 0, merged: 0, more: 0 },
    };
    expect(card.fold[0]!.prs).toHaveLength(5);
  });

  it("names no type, state or category of a process, and none of what was dropped", () => {
    const source = readFileSync(fileURLToPath(new URL("./models.ts", import.meta.url)), "utf8");
    const literals = [...source.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g)].map((m) =>
      m[2]!.trim(),
    );
    const names = new Set<string>(["PBI", "BUG", "Task"]);
    for (const slug of ["basic", "agile", "scrum", "cmmi"] as const)
      for (const type of processModelOf(slug).types) {
        names.add(type.name);
        for (const state of type.states) names.add(state.name);
      }
    for (const c of STATE_CATEGORIES) names.delete(c);
    expect(literals.filter((l) => names.has(l))).toEqual([]);
    for (const dropped of ["sizeOver", "CardCiRun", "stateYou", "strip:"])
      expect(source).not.toContain(dropped);
  });
});
