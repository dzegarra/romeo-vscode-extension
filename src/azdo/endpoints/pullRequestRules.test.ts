import { describe, expect, it } from "vitest";
import { makeGateway, sentBody } from "../../../test/support/fakeGateway";
import { addPrLabel, changedPaths, prLabels } from "./pullRequests";

describe("changedPaths (API-PR-20)", () => {
  it("reads the last iteration against 0 and uses originalPath for a deleted file", async () => {
    const { gateway, calls } = makeGateway([
      {
        body: {
          changeEntries: [
            { item: { path: "/a/b.md" }, changeType: "add" },
            { item: { path: null }, originalPath: "/c.md", changeType: "delete" },
          ],
        },
      },
    ]);
    expect(await changedPaths(gateway, "o", "r1", 7, 3)).toEqual(["a/b.md", "c.md"]);
    expect(calls[0]!.url.pathname).toBe(
      "/o/_apis/git/repositories/r1/pullrequests/7/iterations/3/changes",
    );
    expect(calls[0]!.url.searchParams.get("$compareTo")).toBe("0");
  });

  it("follows a page that says more follow, and throws past the page cap (never a cut list)", async () => {
    const page = (n: number, more: boolean) => ({
      body: {
        changeEntries: [{ item: { path: `/f${n}` } }],
        ...(more ? { nextSkip: n + 1, nextTop: 1 } : {}),
      },
    });
    const ok = makeGateway([page(0, true), page(1, false)]);
    expect(await changedPaths(ok.gateway, "o", "r1", 7, 3)).toEqual(["f0", "f1"]);
    expect(ok.calls[1]!.url.searchParams.get("$skip")).toBe("1");
    const endless = makeGateway(Array.from({ length: 6 }, (_, i) => page(i, true)));
    await expect(changedPaths(endless.gateway, "o", "r1", 7, 3)).rejects.toThrow(/too many/);
  });
});

describe("labels (API-PR-19)", () => {
  it("reads the active labels", async () => {
    const { gateway, calls } = makeGateway([
      {
        body: {
          value: [
            { name: "a", active: true },
            { name: "b", active: false },
          ],
        },
      },
    ]);
    expect(await prLabels(gateway, "o", "r1", 7)).toEqual(["a"]);
    expect(calls[0]!.url.pathname).toBe("/o/_apis/git/repositories/r1/pullrequests/7/labels");
  });

  it("adds one with a POST of its name", async () => {
    const { gateway, calls } = makeGateway([{ body: { id: "x", name: "no-notes" } }]);
    await addPrLabel(gateway, "o", "r1", 7, "no-notes");
    expect(calls[0]!.init.method).toBe("POST");
    expect(calls[0]!.url.pathname).toBe("/o/_apis/git/repositories/r1/pullrequests/7/labels");
    expect(sentBody(calls[0]!.init)).toEqual({ name: "no-notes" });
  });
});
