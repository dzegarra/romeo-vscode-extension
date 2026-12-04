import { describe, expect, it } from "vitest";
import { fillTemplate, nameSteps, parseWithTemplate, placeholdersOf } from "./fill";

// Ported from OLD naming.test.ts (branch parsing, module lists), with the old fixed format
// `<type>/<module>/<id>-<slug>` as a template instead of code.
const TEMPLATE = "{type}/{module}/{id}-{title}";

describe("placeholdersOf / fillTemplate", () => {
  it("lists each placeholder once, in order", () => {
    expect(placeholdersOf("{a}/{b}/{a}-{text}")).toEqual(["a", "b", "text"]);
    expect(placeholdersOf("no tokens")).toEqual([]);
  });
  it("fills the given values and drops the others", () => {
    expect(fillTemplate("[{ids}] {module}: {text}", { ids: "123,554", text: "Do it" })).toBe(
      "[123,554] : Do it",
    );
  });
});

describe("nameSteps", () => {
  const lists = { module: ["fui-admin", "pmui-dashboard"], empty: [] };
  it("asks list placeholders in template order, then {text}", () => {
    const steps = nameSteps({
      template: "[{ids}] {module}: {text}",
      known: ["ids", "id", "title"],
      lists,
    });
    expect(steps).toEqual([
      { kind: "list", name: "module", values: ["fui-admin", "pmui-dashboard"] },
      { kind: "text", name: "text" },
    ]);
  });
  it("an unknown placeholder or an empty list is free text", () => {
    const steps = nameSteps({ template: "{empty}/{other}/{id}", known: ["id"], lists });
    expect(steps).toEqual([
      { kind: "text", name: "empty" },
      { kind: "text", name: "other" },
    ]);
  });
  it("known placeholders ask nothing; a template of them only has no step", () => {
    expect(nameSteps({ template: "{id}-{title}", known: ["id", "title"], lists: {} })).toEqual([]);
  });
  it("preselects the value read from the branch, else the one its value map gives", () => {
    const base = {
      template: "{module}/{area}",
      known: [],
      lists: { module: ["a", "b"], area: ["x", "y"] },
    };
    const direct = nameSteps({ ...base, fromBranch: { module: "b" } });
    expect(direct[0]).toEqual({
      kind: "list",
      name: "module",
      values: ["a", "b"],
      preselected: "b",
    });
    const mapped = nameSteps({
      ...base,
      fromBranch: { module: "b" },
      valueMaps: { area: { from: "module", values: { b: "y" } } },
    });
    expect(mapped[1]).toEqual({ kind: "list", name: "area", values: ["x", "y"], preselected: "y" });
  });
  it("preselects nothing for a value that is not in the list or a branch that did not parse", () => {
    const base = { template: "{module}", known: [], lists: { module: ["a"] } };
    expect(nameSteps({ ...base, fromBranch: { module: "zzz" } })[0]).toEqual({
      kind: "list",
      name: "module",
      values: ["a"],
    });
    expect(nameSteps({ ...base, fromBranch: undefined })[0]).not.toHaveProperty("preselected");
  });
});

describe("parseWithTemplate", () => {
  it("parses branch names", () => {
    expect(parseWithTemplate(TEMPLATE, "feature/fui-admin/5641-network-restart-button")).toEqual({
      type: "feature",
      module: "fui-admin",
      id: "5641",
      title: "network-restart-button",
    });
    expect(parseWithTemplate(TEMPLATE, "refs/heads/bugfix/fui-common/66499-datagrid")?.id).toBe(
      "66499",
    );
  });
  it("does not parse a branch that does not fit", () => {
    expect(parseWithTemplate(TEMPLATE, "develop")).toBeUndefined();
    expect(parseWithTemplate(TEMPLATE, "devops/build-scripts-update")).toBeUndefined();
    expect(parseWithTemplate(TEMPLATE, "10028_Change_Useless_dropdown")).toBeUndefined();
    expect(parseWithTemplate("no tokens", "no tokens")).toBeUndefined();
  });
  it("a shorter template parses the branches that follow it (the old devops/<id>-<name>)", () => {
    expect(
      parseWithTemplate("devops/{id}-{title}", "refs/heads/devops/5642-build-scripts"),
    ).toEqual({
      id: "5642",
      title: "build-scripts",
    });
  });
  it("keeps the literal text of the template literally", () => {
    expect(parseWithTemplate("v1.0/{id}", "v1x0/5")).toBeUndefined();
    expect(parseWithTemplate("v1.0/{id}", "v1.0/5")).toEqual({ id: "5" });
  });
});
