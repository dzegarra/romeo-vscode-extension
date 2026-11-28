import { describe, expect, it } from "vitest";
import { MAX_ID, MAX_LIST, parseTimelineMessage } from "./timelineProtocol";

describe("page messages of the Sprint timeline are validated by the host (014 T009)", () => {
  it("accepts the known messages and returns them", () => {
    for (const m of [
      { type: "ready" },
      { type: "refresh" },
      { type: "expand", ids: ["item:1", "pr:r/2"] },
      { type: "expand", ids: [] },
      { type: "hoverPr", key: "r1:7" },
      { type: "openItem", id: 12 },
      { type: "openPr", key: "r1:7" },
      { type: "createPr", taskId: 9 },
      { type: "checkout", key: "r1:7" },
      { type: "chooseIterations", ids: ["a", "b"] },
      { type: "fold", section: "done" },
      { type: "setFolds", sections: ["inProgress", "done"], folded: true },
      { type: "setOption", option: { name: "density", value: "compact" } },
      { type: "setOption", option: { name: "zoom", value: 150 } },
      { type: "setOption", option: { name: "showWeekends", value: true } },
      {
        type: "setOption",
        option: { name: "completionColour", value: "process" },
      },
      { type: "setOption", option: { name: "zoomModifier", value: "shift" } },
    ])
      expect(parseTimelineMessage(m), JSON.stringify(m)).toEqual(m);
  });

  it("drops fields the contract does not have", () => {
    expect(parseTimelineMessage({ type: "openItem", id: 3, extra: "x" })).toEqual({
      type: "openItem",
      id: 3,
    });
  });

  it("refuses anything else", () => {
    const long = "x".repeat(MAX_ID + 1);
    for (const m of [
      null,
      undefined,
      "ready",
      {},
      { type: "eval" },
      { type: "openItem" },
      { type: "openItem", id: "3" },
      { type: "openItem", id: 0 },
      { type: "openItem", id: 1.5 },
      { type: "createPr", taskId: -1 },
      { type: "openPr" },
      { type: "openPr", key: "" },
      { type: "openPr", key: long },
      { type: "checkout", key: 4 },
      { type: "expand", ids: "a" },
      { type: "expand", ids: [1] },
      { type: "expand", ids: [long] },
      {
        type: "expand",
        ids: Array.from({ length: MAX_LIST + 1 }, (_, i) => `i${i}`),
      },
      { type: "chooseIterations" },
      { type: "fold", section: "other" },
      { type: "setFolds", sections: ["other"], folded: true },
      { type: "setFolds", sections: ["done"] },
      { type: "setOption" },
      { type: "setOption", option: { name: "unknown", value: true } },
      { type: "setOption", option: { name: "density", value: "wide" } },
      { type: "setOption", option: { name: "zoom", value: 5 } },
      { type: "setOption", option: { name: "zoom", value: 5000 } },
      { type: "setOption", option: { name: "zoom", value: "100" } },
      { type: "setOption", option: { name: "showWeekends", value: "yes" } },
    ])
      expect(parseTimelineMessage(m), JSON.stringify(m)).toBeUndefined();
  });

  it("accepts the largest list", () => {
    const ids = Array.from({ length: MAX_LIST }, (_, i) => `i${i}`);
    expect(parseTimelineMessage({ type: "expand", ids })).toEqual({
      type: "expand",
      ids,
    });
  });
});
