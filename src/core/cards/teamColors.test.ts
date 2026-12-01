import { describe, expect, it } from "vitest";
import { parseTeamColors, teamColorOverride } from "./teamColors";
import { teamOf } from "./workItemCard";

const FOLLOWED = ["Alpha Team", "Beta Squad"];

describe("teams.colors (FR-006)", () => {
  it("an entry wins over the palette pick, matched without case", () => {
    const colors = parseTeamColors({ "alpha TEAM": "#E5484D" });
    expect(teamColorOverride("Alpha Team", colors)).toBe("#e5484d");
    expect(teamOf("Alpha Team", FOLLOWED, colors)?.override).toBe("#e5484d");
  });

  it("a team without an entry keeps the palette pick", () => {
    const colors = parseTeamColors({ "Alpha Team": "#e5484d" });
    const beta = teamOf("Beta Squad", FOLLOWED, colors);
    expect(beta?.override).toBeUndefined();
    expect(beta?.colour).toBe(teamOf("Beta Squad", FOLLOWED)?.colour);
  });

  it("invalid values and shapes are ignored", () => {
    const colors = parseTeamColors({
      "Alpha Team": "red",
      "Beta Squad": "#fff",
      Gamma: 5,
      Delta: "#12345g",
    });
    expect(colors.size).toBe(0);
    expect(parseTeamColors(undefined).size).toBe(0);
    expect(parseTeamColors(["#ffffff"]).size).toBe(0);
    expect(teamOf("Alpha Team", FOLLOWED, colors)?.override).toBeUndefined();
  });
});
