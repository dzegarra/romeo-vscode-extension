import { describe, expect, it } from "vitest";
import { itemPathToNodePath, nodePathToItemPath, pathIsUnder } from "./paths";

describe("paths (API-TEAM-8)", () => {
  it("node path ↔ item path, nested", () => {
    expect(nodePathToItemPath("\\My Scrum project\\Iteration\\Release 1\\B Sprint 1")).toBe(
      "My Scrum project\\Release 1\\B Sprint 1",
    );
    expect(itemPathToNodePath("My Scrum project\\Release 1\\B Sprint 1", "Iteration")).toBe(
      "\\My Scrum project\\Iteration\\Release 1\\B Sprint 1",
    );
    expect(nodePathToItemPath("\\P\\Area\\Team B")).toBe("P\\Team B");
    expect(nodePathToItemPath("\\P\\Iteration")).toBe("P");
  });

  it("pathIsUnder: case-insensitive, on backslash boundaries", () => {
    expect(pathIsUnder("p\\team b\\x", "P\\Team B", true)).toBe(true);
    expect(pathIsUnder("P\\Team B\\x", "P\\Team B", false)).toBe(false);
    expect(pathIsUnder("P\\Team Bx", "P\\Team B", true)).toBe(false);
    expect(pathIsUnder("P\\Team B", "P\\Team B", false)).toBe(true);
  });
});
