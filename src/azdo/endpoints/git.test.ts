import { describe, expect, it } from "vitest";
import { makeGateway } from "../../../test/support/fakeGateway";
import { branchStats, commitsNotInTarget, pathExists } from "./git";

describe("branchStats (API-GIT-5)", () => {
  it("asks every branch of the repository in one request, without a name", async () => {
    const { gateway, calls } = makeGateway([
      {
        body: {
          value: [
            { name: "main", aheadCount: 0, behindCount: 0 },
            { name: "feature/12-pay", aheadCount: 2, behindCount: 3 },
            { name: "feature/13-x", aheadCount: 1 },
          ],
        },
      },
    ]);
    const behind = await branchStats(gateway, "o", "r1", "main");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url.pathname).toBe("/o/_apis/git/repositories/r1/stats/branches");
    expect(calls[0]!.url.searchParams.get("baseVersionDescriptor.version")).toBe("main");
    expect(calls[0]!.url.searchParams.get("baseVersionDescriptor.versionType")).toBe("branch");
    expect(calls[0]!.url.searchParams.has("name")).toBe(false);
    expect(behind.get("feature/12-pay")).toBe(3);
    expect(behind.get("main")).toBe(0);
    // A row without a count is unknown, not 0 (constitution II).
    expect(behind.has("feature/13-x")).toBe(false);
  });
});

describe("pathExists (API-PR-22)", () => {
  it("lists the files under the folder, on the branch asked", async () => {
    const { gateway, calls } = makeGateway([
      {
        body: {
          count: 3,
          value: [
            { path: "/t001", isFolder: true },
            { path: "/t001/a.md", isFolder: false },
            { path: "/t001/sub/b.md" },
          ],
        },
      },
    ]);
    const files = await pathExists(gateway, "o", "r1", "/t001", "main");
    expect(files).toEqual(["t001/a.md", "t001/sub/b.md"]);
    const q = calls[0]!.url.searchParams;
    expect(calls[0]!.url.pathname).toBe("/o/_apis/git/repositories/r1/items");
    expect(q.get("scopePath")).toBe("/t001");
    expect(q.get("recursionLevel")).toBe("Full");
    expect(q.get("versionDescriptor.version")).toBe("main");
  });

  it("answers no files for a 404 and uses the default branch without one", async () => {
    const { gateway, calls } = makeGateway([
      { status: 404, body: { typeKey: "GitItemNotFoundException" } },
    ]);
    expect(await pathExists(gateway, "o", "r1", "/none")).toEqual([]);
    expect(calls[0]!.url.searchParams.has("versionDescriptor.version")).toBe(false);
  });
});

describe("commitsNotInTarget (API-PR-23)", () => {
  it("asks the target as itemVersion and the source as compareVersion, newest first", async () => {
    const { gateway, calls } = makeGateway([
      { body: { count: 2, value: [{ comment: "Second\n\nbody" }, { comment: "First" }] } },
    ]);
    expect(await commitsNotInTarget(gateway, "o", "r1", "main", "feature/x")).toEqual([
      "Second\n\nbody",
      "First",
    ]);
    const q = calls[0]!.url.searchParams;
    expect(calls[0]!.url.pathname).toBe("/o/_apis/git/repositories/r1/commits");
    expect(q.get("searchCriteria.itemVersion.version")).toBe("main");
    expect(q.get("searchCriteria.compareVersion.version")).toBe("feature/x");
    expect(q.get("searchCriteria.compareVersion.versionType")).toBe("branch");
  });
});
