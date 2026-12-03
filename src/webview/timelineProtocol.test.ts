import { describe, expect, it } from "vitest";
import { MAX_ID, MAX_LIST, MAX_NAME, parseTimelineMessage, revealOf } from "./timelineProtocol";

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
      { type: "fold", section: "reviewed" },
      { type: "setFolds", sections: ["inProgress", "done"], folded: true },
      { type: "setOption", option: { name: "density", value: "compact" } },
      { type: "setOption", option: { name: "zoom", value: 150 } },
      { type: "setOption", option: { name: "showWeekends", value: true } },
      { type: "setOption", option: { name: "showReviews", value: false } },
      {
        type: "setOption",
        option: { name: "completionColour", value: "process" },
      },
      { type: "setOption", option: { name: "zoomModifier", value: "shift" } },
      { type: "setScope", scope: "team" },
      { type: "setScope", scope: "mine" },
      { type: "togglePerson", person: { id: "p1", name: "Ann Lee" } },
      {
        type: "togglePerson",
        person: { id: "p1", name: "Ann Lee", uniqueName: "a@x.test" },
      },
      {
        type: "toggleTeam",
        team: { id: "t1", name: "Alpha", projectId: "pr1" },
      },
      // A team of the setting without a project is shown as unreadable, and can be unticked.
      { type: "toggleTeam", team: { id: "t1", name: "Alpha", projectId: "" } },
      { type: "clearPeople" },
      { type: "openPeople" },
      { type: "retryTeam" },
      { type: "foldPerson", id: "p1" },
      { type: "foldPersonSection", id: "p1", section: "done", folded: true },
    ])
      expect(parseTimelineMessage(m), JSON.stringify(m)).toEqual(m);
  });

  it("drops fields the contract does not have in the picker's messages too", () => {
    expect(
      parseTimelineMessage({
        type: "togglePerson",
        person: { id: "p", name: "A", extra: 1 },
        more: true,
      }),
    ).toEqual({ type: "togglePerson", person: { id: "p", name: "A" } });
  });

  it("drops fields the contract does not have", () => {
    expect(parseTimelineMessage({ type: "openItem", id: 3, extra: "x" })).toEqual({
      type: "openItem",
      id: 3,
    });
  });

  it("refuses anything else", () => {
    const long = "x".repeat(MAX_ID + 1);
    const longName = "x".repeat(MAX_NAME + 1);
    for (const m of [
      { type: "setScope" },
      { type: "setScope", scope: "all" },
      { type: "togglePerson" },
      { type: "togglePerson", person: "p1" },
      { type: "togglePerson", person: { id: "", name: "A" } },
      { type: "togglePerson", person: { id: long, name: "A" } },
      { type: "togglePerson", person: { id: "p", name: "" } },
      { type: "togglePerson", person: { id: "p", name: "  " } },
      { type: "togglePerson", person: { id: "p", name: longName } },
      { type: "togglePerson", person: { id: "p", name: "A", uniqueName: 4 } },
      {
        type: "togglePerson",
        person: { id: "p", name: "A", uniqueName: longName },
      },
      { type: "toggleTeam", team: { id: "t", name: "T" } },
      { type: "toggleTeam", team: { id: "t", name: "T", projectId: long } },
      { type: "toggleTeam", team: { id: 3, name: "T", projectId: "p" } },
      { type: "foldPerson" },
      { type: "foldPerson", id: long },
      { type: "foldPersonSection", id: "p1", section: "done" },
      { type: "foldPersonSection", id: "p1", section: "other", folded: true },
      { type: "foldPersonSection", id: long, section: "done", folded: true },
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
      { type: "setOption", option: { name: "showReviews", value: "no" } },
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

describe("the reveal message of the host (017)", () => {
  it("gives the id of a well-formed message only", () => {
    expect(revealOf({ type: "reveal", id: 24 })).toBe(24);
    expect(revealOf({ type: "reveal", id: "24" })).toBeUndefined();
    expect(revealOf({ type: "reveal", id: 0 })).toBeUndefined();
    expect(revealOf({ type: "model", id: 24 })).toBeUndefined();
    expect(revealOf(null)).toBeUndefined();
  });
});
