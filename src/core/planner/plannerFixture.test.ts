import { describe, expect, it } from "vitest";
import { NESTED_TEAM, RELEASE_NODE, UX_TEAM, releaseNodeFixture } from "./plannerFixture";

describe("release node fixture (050)", () => {
  it("has a UX team on the dated release node, sibling teams under it and a nested team", () => {
    const input = releaseNodeFixture();
    const byName = (n: string) => input.teams.find((t) => t.name === n);
    expect(byName(UX_TEAM)?.sprints.map((s) => s.path)).toEqual([RELEASE_NODE]);
    expect(byName(NESTED_TEAM)?.sprints).toHaveLength(2);
    expect(input.teams.length).toBeGreaterThanOrEqual(5);
    expect(input.tree[0]?.children.find((c) => c.path === RELEASE_NODE)?.start).toBeDefined();
  });
});
