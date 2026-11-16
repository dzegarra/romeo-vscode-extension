import { describe, expect, it } from "vitest";
import { VOTES, voteKind, voteLabel, voteOf, votePickItems, votedText } from "./vote";

describe("vote values (009 story 2, API-PR-2)", () => {
  it("the four votes, then nothing else", () => {
    expect(VOTES.map((v) => v.value)).toEqual([10, 5, -5, -10]);
  });

  it("labels are the actions; the same votes said after the fact", () => {
    expect([10, 5, -5, -10].map(voteLabel)).toEqual([
      "Approve",
      "Approve with suggestions",
      "Wait for author",
      "Reject",
    ]);
    expect(voteLabel(0)).toBe("No vote");
    expect([10, 5, -5, -10].map(votedText)).toEqual([
      "You approved",
      "You approved with suggestions",
      "You are waiting for the author",
      "You rejected it",
    ]);
    expect(votedText(0)).toBeUndefined();
  });

  it("an unknown value has no label and no kind (constitution II)", () => {
    expect(voteLabel(3)).toBeUndefined();
    expect(voteKind(3)).toBeUndefined();
  });

  it("kinds: approvals, a wait and a rejection", () => {
    expect([10, 5, -5, -10].map(voteKind)).toEqual(["approve", "approve", "wait", "reject"]);
    expect(voteKind(0)).toBeUndefined();
  });
});

describe("votePickItems", () => {
  it("before I voted: the four votes, each naming its effect, no reset", () => {
    const items = votePickItems(0);
    expect(items.map((i) => i.key)).toEqual(["10", "5", "-5", "-10"]);
    expect(items.every((i) => (i.detail ?? "").length > 0)).toBe(true);
    expect(items.some((i) => i.description?.includes("current"))).toBe(false);
  });

  it("when I voted: my current vote is marked and Reset vote is offered last", () => {
    const items = votePickItems(-5);
    expect(items.map((i) => i.key)).toEqual(["10", "5", "-5", "-10", "0"]);
    expect(items.find((i) => i.key === "-5")?.description).toBe("Your current vote");
    expect(items.at(-1)).toMatchObject({ label: "Reset vote" });
  });

  it("a vote the list does not know is not offered as the current one", () => {
    expect(votePickItems(3).find((i) => i.description)).toBeUndefined();
  });
});

describe("voteOf", () => {
  it("reads only the keys the pick offers", () => {
    expect(voteOf("10")).toBe(10);
    expect(voteOf("-10")).toBe(-10);
    expect(voteOf("0")).toBe(0);
    expect(voteOf("7")).toBeUndefined();
    expect(voteOf("x")).toBeUndefined();
  });
});
