import { describe, expect, it } from "vitest";
import { buildTeamPalette, parseTeamColors, teamColorOverride, teamPaint } from "./teamColors";
import { teamColour } from "./teamInitials";
import { teamOf } from "./workItemCard";

const FOLLOWED = ["Alpha Team", "Beta Squad"];

describe("teams.colors (FR-006)", () => {
  it("an entry wins over the palette pick, matched without case", () => {
    const colors = buildTeamPalette(FOLLOWED, parseTeamColors({ "alpha TEAM": "#E5484D" }));
    expect(teamColorOverride("Alpha Team", parseTeamColors({ "alpha TEAM": "#E5484D" }))).toBe(
      "#e5484d",
    );
    expect(teamOf("Alpha Team", FOLLOWED, colors)?.override).toBe("#e5484d");
  });

  it("a team without an entry keeps the palette pick", () => {
    const colors = buildTeamPalette(FOLLOWED, parseTeamColors({ "Alpha Team": "#e5484d" }));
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
    expect(
      teamOf("Alpha Team", FOLLOWED, buildTeamPalette(FOLLOWED, colors))?.override,
    ).toBeUndefined();
  });
});

describe("buildTeamPalette and teamPaint", () => {
  it("gives followed teams distinct colours, keyed by lower-case name", () => {
    const names = ["Automation Apps", "Interface Apps", "Measurement Apps", "Platform"];
    const palette = buildTeamPalette(names, parseTeamColors(undefined));
    expect(new Set(names.map((n) => teamPaint(n, palette).colour)).size).toBe(names.length);
    expect(teamPaint("INTERFACE apps", palette)).toEqual(palette["interface apps"]);
  });

  it("adds overrides without case; an override-only team keeps its hash colour", () => {
    const palette = buildTeamPalette(
      ["Alpha Team"],
      parseTeamColors({ "ALPHA team": "#112233", Other: "#445566" }),
    );
    expect(teamPaint("alpha TEAM", palette).override).toBe("#112233");
    expect(teamPaint("Other", palette)).toEqual({
      colour: teamColour("Other"),
      override: "#445566",
    });
  });

  it("a team outside the palette falls back to its hash", () => {
    const palette = buildTeamPalette(["Alpha Team"], parseTeamColors(undefined));
    expect(teamPaint("Stranger", palette)).toEqual({ colour: teamColour("Stranger") });
    expect(teamPaint("Stranger", undefined)).toEqual({ colour: teamColour("Stranger") });
  });
});
