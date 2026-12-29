import { describe, expect, it } from "vitest";
import type { TeamSprint } from "../core/planner/release";
import { nextSprintAfterRelease } from "./plannerStore";

const sprint = (path: string, start: number, end: number): TeamSprint => ({
  team: "A",
  path,
  name: path,
  start,
  end,
});
const release = { kind: "node", path: "P\\R1" } as const;

describe("nextSprintAfterRelease", () => {
  it("is the first sprint after the release's last one", () => {
    const next = sprint("P\\R2\\S3", 129, 142);
    expect(nextSprintAfterRelease(release, [next, sprint("P\\R1\\S1", 100, 113)])).toEqual(next);
  });
  it("is none for a release-long team: the release iteration is its one sprint (060/FR-001)", () => {
    const sprints = [sprint("P\\R1", 100, 200), sprint("P\\R2", 201, 300)];
    expect(nextSprintAfterRelease(release, sprints)).toBeUndefined();
  });
});
