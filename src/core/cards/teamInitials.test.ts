import { describe, expect, it } from "vitest";
import { teamBadges, teamColour, teamColours, teamInitials, TEAM_COLOURS } from "./teamInitials";

describe("teamInitials", () => {
  it.each([
    ["UX", "UX"],
    ["Platform Team", "PLA"],
    ["Checkout", "CHE"],
    ["Data Insights", "DI"],
    ["Interface Apps", "IA"],
    ["UI Development Team", "UD"],
    ["Mobile Alpha Beta Gamma", "MAB"],
    ["Core", "COR"],
    ["QA", "QA"],
  ])("%s -> %s", (name, expected) => {
    expect(teamInitials(name)).toBe(expected);
  });

  it("an empty name gives an empty badge", () => {
    expect(teamInitials("")).toBe("");
  });
});

describe("teamColour", () => {
  it("is a stable index of the palette", () => {
    const c = teamColour("Platform Team");
    expect(c).toBe(teamColour("Platform Team"));
    for (const n of ["A", "B", "Team Alpha", "Team Beta", "Zeta"]) {
      expect(teamColour(n)).toBeGreaterThanOrEqual(0);
      expect(teamColour(n)).toBeLessThan(TEAM_COLOURS);
    }
  });
});

describe("teamColour: always the same index for a name", () => {
  it("is the same on every call and whatever the case of the name", () => {
    for (const n of ["Alpha Team", "Beta Squad", "Checkout", ""]) {
      const first = teamColour(n);
      for (let i = 0; i < 5; i++) expect(teamColour(n)).toBe(first);
      expect(teamColour(n.toUpperCase())).toBe(first);
      expect(teamColour(n.toLowerCase())).toBe(first);
    }
  });
});

describe("teamBadges: the same initials (spec Edge Cases)", () => {
  it("two teams with the same initials get one more letter of the last word", () => {
    const badges = teamBadges(["Mobile Apps", "Marketing Analytics"]);
    expect(badges.get("Mobile Apps")?.initials).toBe("MAP");
    expect(badges.get("Marketing Analytics")?.initials).toBe("MAN");
  });

  it("teams that differ keep their initials", () => {
    const badges = teamBadges(["Platform Team", "UX"]);
    expect(badges.get("Platform Team")?.initials).toBe("PLA");
    expect(badges.get("UX")?.initials).toBe("UX");
  });

  it("two one-word teams sharing three letters take the fourth (board: PAYM, PAYR)", () => {
    const badges = teamBadges(["Payments", "Payroll", "Checkout"]);
    expect(badges.get("Payments")?.initials).toBe("PAYM");
    expect(badges.get("Payroll")?.initials).toBe("PAYR");
    expect(badges.get("Checkout")?.initials).toBe("CHE");
  });

  it("keeps lengthening until the badges differ", () => {
    const badges = teamBadges(["Red Apple", "Rose Axe", "Rust Anvil"]);
    const list = [...badges.values()].map((b) => b.initials);
    expect(new Set(list).size).toBe(3);
  });

  it("the same name twice is one team", () => {
    expect(teamBadges(["UX", "UX"]).size).toBe(1);
  });
});

describe("teamColours", () => {
  it("gives teams of one set different colours while the palette has room", () => {
    const names = ["Automation Apps", "Interface Apps", "Measurement Apps", "Platform"];
    // Two of these share a hash slot on their own.
    expect(teamColour("Interface Apps")).toBe(teamColour("Measurement Apps"));
    const colours = teamColours(names);
    expect(new Set(colours.values()).size).toBe(names.length);
    expect(teamColours([...names].reverse())).toEqual(colours);
  });

  it("keeps the hash slot past sixteen teams", () => {
    const names = "ABCDEFGHIJKLMNOPQ".split("");
    expect(teamColours(names).get("Q")).toBe(teamColour("Q"));
  });
});
