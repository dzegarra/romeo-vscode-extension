import { describe, expect, it } from "vitest";
import { nodeFinder, pathKey, pathKeyOf } from "./paths";

describe("pathKeyOf", () => {
  it("meets the classification-node and the team-sprint format", () => {
    expect(pathKeyOf("\\My Scrum project\\Iteration\\Release 1\\B Sprint 1")).toBe(
      pathKeyOf("My Scrum project\\Release 1\\B Sprint 1"),
    );
  });
  it("meets the area node path and the team value", () => {
    expect(pathKeyOf("\\P\\Area\\Team A\\Sub")).toBe(pathKeyOf("P\\Team A\\Sub"));
  });
  it("is the project name for the root in both formats", () => {
    expect(pathKeyOf("\\My Project\\Iteration")).toBe(pathKey(["My Project"]));
    expect(pathKeyOf("\\My Project\\Area")).toBe(pathKey(["My Project"]));
    expect(pathKeyOf("My Project")).toBe(pathKey(["My Project"]));
  });
  it("compares without case", () => {
    expect(pathKeyOf("p\\team a")).toBe(pathKeyOf("\\P\\Area\\Team A"));
  });
  it("keeps a node that is called like the structure segment when there is no leading backslash", () => {
    expect(pathKeyOf("P\\Area\\X")).not.toBe(pathKeyOf("P\\X"));
  });
});

describe("nodeFinder", () => {
  const nodes = [
    { identifier: "AAA", key: pathKey(["P"]) },
    { identifier: "BBB", key: pathKey(["P", "S1"]) },
  ];
  const find = nodeFinder(nodes);
  it("matches by identifier first, without case", () => {
    expect(find("bbb", "P\\Other")).toBe(nodes[1]);
  });
  it("falls back to the path key", () => {
    expect(find("zzz", "P\\s1")).toBe(nodes[1]);
    expect(find(undefined, "\\P\\Iteration\\S1")).toBe(nodes[1]);
  });
  it("finds nothing for an unknown node", () => {
    expect(find("zzz", "P\\S9")).toBeUndefined();
  });
});
