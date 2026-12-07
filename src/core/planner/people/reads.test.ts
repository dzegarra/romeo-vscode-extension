import { describe, expect, it } from "vitest";
import type { ProcessModel } from "../../process/model";
import type { TeamSprint } from "../release";
import {
  completedQuery,
  completedStates,
  lastPastSprints,
  nextSprintStart,
  personKey,
  tasksQuery,
} from "./reads";

const areas = [{ field: "System.AreaPath", value: "P\\A'b", includeChildren: true }];
const sprint = (name: string, start: number, end: number): TeamSprint => ({
  team: "t",
  path: `P\\${name}`,
  name,
  start,
  end,
});

describe("capacity reads", () => {
  it("keys a person by identity id, else sign-in name", () => {
    expect(personKey({ id: "ABC", uniqueName: "a@x" })).toBe("abc");
    expect(personKey({ uniqueName: "A@X" })).toBe("a@x");
    expect(personKey({})).toBeUndefined();
  });

  it("builds the Tasks query: types, no Removed, sprints, team areas; nothing without them", () => {
    const q = tasksQuery({ types: ["T"], removedStates: ["R"], paths: ["P\\S1"], areas })!;
    expect(q).toContain("[System.State] NOT IN ('R')");
    expect(q).toContain("[System.AreaPath] UNDER 'P\\A''b'");
    expect(tasksQuery({ types: [], removedStates: [], paths: ["x"], areas })).toBeUndefined();
    expect(tasksQuery({ types: ["T"], removedStates: [], paths: [], areas })).toBeUndefined();
  });

  it("asks Completed by state names; no Completed state, no query", () => {
    const process = {
      types: [
        {
          name: "Req",
          states: [
            { name: "Finished", category: "Completed" },
            { name: "New", category: "Proposed" },
          ],
        },
        { name: "Other", states: [{ name: "Shipped", category: "Completed" }] },
      ],
    } as unknown as ProcessModel;
    const names = completedStates(process, ["req"]);
    expect(names).toEqual(["Finished"]);
    expect(
      completedQuery({ types: ["Req"], completedStates: names, paths: ["P\\S1"], areas }),
    ).toContain("IN ('Finished')");
    expect(
      completedQuery({ types: ["Req"], completedStates: [], paths: ["P\\S1"], areas }),
    ).toBeUndefined();
  });

  it("takes the last past sprints, oldest first, and the next start", () => {
    const list = [
      sprint("s1", 1, 10),
      sprint("s2", 11, 20),
      sprint("s3", 21, 30),
      sprint("s4", 31, 40),
    ];
    expect(lastPastSprints(list, 35, 2).map((s) => s.name)).toEqual(["s2", "s3"]);
    expect(nextSprintStart(list, 25)).toBe(31);
    expect(nextSprintStart(list, 50)).toBeUndefined();
  });
});
