import { describe, expect, it } from "vitest";
import { tasksSummary, tasksTip } from "./tasksTip.ts";

describe("the words of the tasks line", () => {
  it("says what is done, and what is in progress only while something is", () => {
    expect(tasksSummary({ todo: 1, doing: 2, done: 1, prs: 0 })).toBe(
      "1 of 4 tasks done · 2 in progress",
    );
    expect(tasksSummary({ todo: 1, doing: 0, done: 2, prs: 0 })).toBe("2 of 3 tasks done");
  });
  it("the tooltip counts every state", () => {
    expect(tasksTip({ todo: 1, doing: 2, done: 1, prs: 0 })).toBe(
      "1 of 4 tasks done · 1 to do, 2 in progress",
    );
  });
});
