import { describe, expect, it } from "vitest";
import { makeGateway } from "../../../test/support/fakeGateway";
import { branchStats } from "./git";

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
