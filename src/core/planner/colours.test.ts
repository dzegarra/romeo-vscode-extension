import { describe, expect, it } from "vitest";
import {
  colourLane,
  colourOf,
  groupTone,
  isHexColour,
  lightVariant,
  NEUTRAL_HUE,
  PALETTE,
  preferredIndex,
  shadeOf,
  teamHue,
  themedHue,
} from "./colours";

describe("epic colours (PLANNER-19)", () => {
  it("is stable per key", () => {
    expect(preferredIndex(51234)).toBe(preferredIndex("51234"));
    expect(PALETTE).toContain(colourOf(7));
  });

  it("never repeats the colour of the previous Epic of a lane", () => {
    const colours = colourLane(Array.from({ length: 200 }, (_, i) => 1000 + i));
    colours.slice(1).forEach((colour, i) => {
      expect(colour).not.toBe(colours[i]);
    });
  });

  it("takes the next free colour when two equal keys follow each other", () => {
    const [first, second] = colourLane([5, 5]);
    expect(first).not.toBe(second);
  });

  it("lets the user choose a colour, and ignores one that is not hex", () => {
    expect(colourLane([1, 2], { "1": "#AABBCC", "2": "#aabbcc" })).toEqual(["#aabbcc", "#aabbcc"]);
    expect(colourLane([1], { "1": "blue" })[0]).toBe(colourOf(1));
    expect(isHexColour("#12abEF")).toBe(true);
    expect(isHexColour("#12ab")).toBe(false);
  });

  it("has a darker variant for the light theme", () => {
    expect(lightVariant(PALETTE[0])).not.toBe(PALETTE[0]);
    expect(lightVariant("#123456")).toBe("#123456");
    expect(themedHue(PALETTE[2], false)).toBe(PALETTE[2]);
    expect(themedHue(PALETTE[2], true)).not.toBe(PALETTE[2]);
  });

  it("colours a team by its place, neutral when unknown", () => {
    expect(teamHue("B", ["A", "B"])).toBe(PALETTE[1]);
    expect(teamHue("Z", ["A", "B"])).toBe(NEUTRAL_HUE);
    expect(teamHue(undefined, ["A"])).toBe(NEUTRAL_HUE);
  });
});

describe("shade and tone", () => {
  it("readiness is the tone; risk goes by the worst badge, and done stays done", () => {
    expect(shadeOf("committed", ["error"], "readiness")).toBe("committed");
    expect(shadeOf("committed", ["warn", "error"], "risk")).toBe("strong");
    expect(shadeOf("committed", ["warn"], "risk")).toBe("medium");
    expect(shadeOf("committed", ["soft"], "risk")).toBe("light");
    expect(shadeOf("done", ["error"], "risk")).toBe("done");
  });

  it("a group takes the least advanced tone of its open Features", () => {
    expect(
      groupTone({
        allDone: false,
        features: [
          { tone: "done", done: false },
          { tone: "committed", done: false },
          { tone: "new", done: true },
        ],
      }),
    ).toBe("committed");
    expect(groupTone({ allDone: true, features: [{ tone: "new", done: false }] })).toBe("done");
    expect(groupTone({ allDone: false, features: [] })).toBe("done");
  });
});
