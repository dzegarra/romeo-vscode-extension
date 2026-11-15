import { describe, expect, it } from "vitest";
import { resolveConnection, settingsAreComplete } from "./resolve";

const azure = (name: string, project = "P") => ({
  name,
  fetchUrl: `https://dev.azure.com/org-${name}/${project}/_git/r`,
});
const github = (name: string) => ({ name, fetchUrl: `https://github.com/o/${name}.git` });

describe("resolveConnection (001/FR-002)", () => {
  it("settings win over the remote", () => {
    expect(resolveConnection({ organization: "o", project: "p" }, [azure("origin")])).toEqual({
      kind: "found",
      org: "o",
      project: "p",
      source: "settings",
    });
    expect(settingsAreComplete({ organization: "o", project: "p" })).toBe(true);
    expect(settingsAreComplete({ organization: "o" })).toBe(false);
  });

  it("remote when there are no settings, origin first", () => {
    expect(resolveConnection({}, [azure("upstream"), azure("origin")])).toMatchObject({
      org: "org-origin",
      source: "remote",
      repo: "r",
    });
  });

  it("then the first Azure DevOps remote", () => {
    expect(
      resolveConnection({}, [github("origin"), azure("second"), azure("third")]),
    ).toMatchObject({ org: "org-second" });
  });

  it("none without settings or an Azure DevOps remote", () => {
    expect(resolveConnection({}, [github("origin")])).toEqual({ kind: "none" });
    expect(resolveConnection({}, [])).toEqual({ kind: "none" });
  });

  it("a project setting alone overrides the remote project", () => {
    expect(resolveConnection({ project: "Other" }, [azure("origin")])).toMatchObject({
      org: "org-origin",
      project: "Other",
    });
  });

  it("an organization setting that differs from the remote is not a connection", () => {
    expect(resolveConnection({ organization: "elsewhere" }, [azure("origin")])).toEqual({
      kind: "none",
    });
  });

  it("blank settings are ignored", () => {
    expect(resolveConnection({ organization: " ", project: "" }, [azure("origin")])).toMatchObject({
      source: "remote",
    });
  });
});
