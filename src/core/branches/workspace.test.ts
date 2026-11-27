import { describe, expect, it } from "vitest";
import { inWorkspace, orderForPicker, pickerEntries } from "./workspace";

const t = (org: string, project: string, repo: string) => ({ org, project, repo });
const scope = { org: "Acme", project: "Web" };

describe("inWorkspace (013 T009)", () => {
  it("unknown targets give undefined", () => {
    expect(inWorkspace({ ...scope, name: "api" }, undefined)).toBeUndefined();
  });

  it("matches org, project and name without case", () => {
    expect(inWorkspace({ ...scope, name: "API" }, [t("acme", "WEB", "api")])).toBe(true);
  });

  it("another org, project or repository gives false", () => {
    const repo = { ...scope, name: "api" };
    expect(inWorkspace(repo, [t("other", "Web", "api")])).toBe(false);
    expect(inWorkspace(repo, [t("Acme", "Other", "api")])).toBe(false);
    expect(inWorkspace(repo, [t("Acme", "Web", "site")])).toBe(false);
    expect(inWorkspace(repo, [])).toBe(false);
  });

  it("a repository reached by two remotes is in the workspace", () => {
    const targets = [t("Acme", "Web", "api"), t("Acme", "Web", "api")];
    expect(inWorkspace({ ...scope, name: "api" }, targets)).toBe(true);
  });
});

describe("orderForPicker (013 T009)", () => {
  const repos = [
    { id: "1", name: "alpha" },
    { id: "2", name: "beta" },
    { id: "3", name: "gamma" },
    { id: "4", name: "delta" },
  ];

  it("workspace first, window's first and preselected, input order kept inside groups", () => {
    const targets = [t("Acme", "Web", "gamma"), t("Acme", "Web", "Beta")];
    const out = orderForPicker(repos, scope, targets, t("Acme", "Web", "gamma"));
    expect(out.map((r) => r.id)).toEqual(["3", "2", "1", "4"]);
    expect(out.map((r) => r.inWorkspace)).toEqual([true, true, false, false]);
    expect(out.map((r) => r.preselected)).toEqual([true, false, false, false]);
  });

  it("without a window repository the first workspace one is preselected", () => {
    const out = orderForPicker(repos, scope, [t("Acme", "Web", "delta")], undefined);
    expect(out.map((r) => r.id)).toEqual(["4", "1", "2", "3"]);
    expect(out[0]?.preselected).toBe(true);
    expect(out.filter((r) => r.preselected)).toHaveLength(1);
  });

  it("unknown targets keep the input order, nothing marked, window's repository preselected", () => {
    const out = orderForPicker(repos, scope, undefined, t("Acme", "Web", "beta"));
    expect(out.map((r) => r.id)).toEqual(["2", "1", "3", "4"]);
    expect(out.every((r) => r.inWorkspace === undefined)).toBe(true);
    expect(out[0]?.preselected).toBe(true);
  });

  it("no workspace repository: nothing preselected", () => {
    const out = orderForPicker(repos, scope, [], undefined);
    expect(out.map((r) => r.id)).toEqual(["1", "2", "3", "4"]);
    expect(out.some((r) => r.preselected)).toBe(false);
  });

  it("a window repository of another project is ignored; duplicates appear once", () => {
    const dup = [...repos, { id: "5", name: "ALPHA" }];
    const out = orderForPicker(dup, scope, [t("Acme", "Web", "alpha")], t("Acme", "Other", "beta"));
    expect(out.map((r) => r.id)).toEqual(["1", "2", "3", "4"]);
    expect(out[0]?.preselected).toBe(true);
  });

  it("keeps the caller's fields", () => {
    const out = orderForPicker(repos, scope, [], undefined);
    expect(out[0]).toMatchObject({ id: "1", name: "alpha" });
  });
});

const SCOPE_FOR_WINDOW = { org: "o", project: "p" };

describe("pickerEntries", () => {
  it("separates the workspace group from the others, with signs", () => {
    const e = pickerEntries([
      { name: "a", inWorkspace: true, isWindow: true },
      { name: "b", inWorkspace: true },
      { name: "c", inWorkspace: false },
    ]);
    expect(e).toEqual([
      { kind: "separator", label: "in this workspace" },
      { kind: "item", label: "$(repo) a", description: "this window", repoIndex: 0 },
      { kind: "item", label: "$(repo) b", repoIndex: 1 },
      { kind: "separator", label: "other repositories of the project" },
      { kind: "item", label: "$(warning) c", description: "not in this workspace", repoIndex: 2 },
    ]);
  });
  it("says this window only for the window's repository, not for a preselected other one", () => {
    const ordered = orderForPicker(
      [{ name: "a" }, { name: "b" }],
      SCOPE_FOR_WINDOW,
      [{ org: "o", project: "p", repo: "b" }],
      undefined,
    );
    expect(ordered[0]?.preselected).toBe(true);
    expect(pickerEntries(ordered).some((x) => x.description === "this window")).toBe(false);
  });
  it("leaves out the workspace separator when only outside repositories exist", () => {
    const e = pickerEntries([{ name: "c", inWorkspace: false }]);
    expect(e.map((x) => x.label)).toEqual(["other repositories of the project", "$(warning) c"]);
  });
  it("is a plain list when membership is unknown", () => {
    expect(pickerEntries([{ name: "a" }, { name: "b", inWorkspace: undefined }])).toEqual([
      { kind: "item", label: "a", repoIndex: 0 },
      { kind: "item", label: "b", repoIndex: 1 },
    ]);
  });
});
