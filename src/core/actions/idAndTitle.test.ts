import { describe, expect, it } from "vitest";
import type { MyWorkList } from "../myWork/model";
import { headOfItem, idAndTitle } from "./idAndTitle";

describe("idAndTitle (017 US1)", () => {
  it("writes the type name as the process names it, the id and the trimmed title", () => {
    expect(idAndTitle("Feature", 32388, "Platform Security")).toBe(
      "Feature 32388: Platform Security",
    );
    expect(idAndTitle("Product Backlog Item", 24, " Pay with a saved card ")).toBe(
      "Product Backlog Item 24: Pay with a saved card",
    );
  });

  it("writes PR for a pull request", () => {
    expect(idAndTitle("PR", 61, " Fix the login ")).toBe("PR 61: Fix the login");
  });
});

describe("headOfItem", () => {
  const list = {
    groups: [
      {
        cards: {
          open: [
            {
              id: 24,
              type: "Story",
              title: "Pay",
              rows: [{ id: 25, type: "Job", title: "Wire it" }],
            },
          ],
          closed: [],
        },
        other: { open: [], closed: [{ id: 30, type: "Defect", title: "Crash", rows: [] }] },
      },
    ],
  } as unknown as MyWorkList;

  it("finds a card, a task row and a closed or other card without a request", () => {
    expect(headOfItem(list, 24)).toEqual({ type: "Story", title: "Pay" });
    expect(headOfItem(list, 25)).toEqual({ type: "Job", title: "Wire it" });
    expect(headOfItem(list, 30)).toEqual({ type: "Defect", title: "Crash" });
    expect(headOfItem(list, 99)).toBeUndefined();
  });
});
