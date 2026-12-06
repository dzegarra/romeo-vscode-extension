import { describe, expect, it } from "vitest";
import { menuEntries, type LinkMenuTarget } from "./linkEdits";
import { LINK_MENU, linkPackageMenus } from "./linkMenu";

const target = (line: LinkMenuTarget["line"]): LinkMenuTarget => ({
  line,
  a: 1,
  b: 2,
  drawn: [1, 2],
});

describe("link menu entries", () => {
  it("offers per line the conversions of menuEntries, plus delete", () => {
    for (const line of ["dependency", "related"] as const) {
      const shown = LINK_MENU.filter((e) => e.lines.includes(line)).map((e) => e.action);
      expect([...shown].sort()).toEqual([...menuEntries(target(line)), "delete"].sort());
    }
  });

  it("shows them on the planner only, unlocked, never in the palette", () => {
    const { context, palette, commands } = linkPackageMenus();
    for (const c of context)
      expect(c.when).toMatch(/^webviewId == 'romeo-azdo\.planner' && planEditing && plannerLink/);
    expect(palette.map((p) => p.when)).toEqual(["false", "false", "false", "false"]);
    expect(commands).toHaveLength(4);
  });
});
