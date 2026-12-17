import { describe, expect, it } from "vitest";
import { alertCount, badgeLines, snoozedText, toFixText, toFixTooltipLines } from "./alertCount";

const items = [
  { id: 1, title: "A", alerts: [{ message: "x" }, { message: "y" }] },
  { id: 2, title: "B", alerts: [] },
  { id: 3, title: "C", alerts: [{ message: "z" }] },
];

describe("alert count", () => {
  it("counts one per item with alerts", () => {
    expect(alertCount(items)).toBe(2);
    expect(alertCount([])).toBe(0);
  });
  it("is hidden at 0 and says N to fix otherwise", () => {
    expect(toFixText(0)).toBeUndefined();
    expect(toFixText(2)).toBe("$(warning) 2 to fix");
  });
  it("names each item and what is wrong in the tooltip", () => {
    expect(toFixTooltipLines(items)).toEqual(["2 work items to fix", "1 A: x; y", "3 C: z"]);
    expect(toFixTooltipLines([items[2]!])[0]).toBe("1 work item to fix");
  });
  it("054: says M snoozed, nothing at 0", () => {
    expect(snoozedText(2)).toBe("2 snoozed");
    expect(snoozedText(0)).toBeUndefined();
  });
  it("gives the badge one line, none at 0", () => {
    expect(badgeLines(3)).toEqual(["3 work items to fix"]);
    expect(badgeLines(0)).toEqual([]);
  });
});
