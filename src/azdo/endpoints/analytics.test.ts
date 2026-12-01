import { describe, expect, it } from "vitest";
import { makeGateway } from "../../../test/support/fakeGateway";
import { AnalyticsRefused, sprintCounts } from "./analytics";

const areas = [{ value: "P\\Team", includeChildren: true }];

describe("sprintCounts (API-ANA-1)", () => {
  it("asks one grouped count on the Analytics host and sums per state category", async () => {
    const { gateway, calls } = makeGateway([
      {
        body: {
          value: [
            { StateCategory: "Proposed", Count: 3 },
            { StateCategory: "InProgress", Count: 4 },
            { StateCategory: "Completed", Count: 5 },
            { StateCategory: "Unknown", Count: 9 },
          ],
        },
      },
    ]);
    const c = await sprintCounts(gateway, "o", "My Project", "P\\S 1", areas);
    expect(c).toEqual({ byCategory: { Proposed: 3, InProgress: 4, Completed: 5 }, total: 12 });
    expect(calls).toHaveLength(1);
    const u = calls[0]!.url;
    expect(u.host).toBe("analytics.dev.azure.com");
    expect(u.pathname).toBe("/o/My%20Project/_odata/v4.0-preview/WorkItems");
    const apply = u.searchParams.get("$apply")!;
    expect(apply).toContain("Iteration/IterationPath eq 'P\\S 1'");
    expect(apply).toContain("startswith(Area/AreaPath,'P\\Team\\')");
    expect(apply).toContain("groupby((StateCategory),aggregate($count as Count))");
  });

  it("leaves out the task-level types, quotes doubled", async () => {
    const { gateway, calls } = makeGateway([{ body: { value: [] } }]);
    await sprintCounts(gateway, "o", "p", "P\\S", areas, ["Thing", "Bob's thing"]);
    const apply = calls[0]!.url.searchParams.get("$apply")!;
    expect(apply).toContain("and WorkItemType ne 'Thing' and WorkItemType ne 'Bob''s thing'");
    const none = makeGateway([{ body: { value: [] } }]);
    await sprintCounts(none.gateway, "o", "p", "P\\S", areas);
    expect(none.calls[0]!.url.searchParams.get("$apply")).not.toContain("WorkItemType");
  });

  it("tolerates an answer without rows", async () => {
    const { gateway } = makeGateway([{ body: {} }]);
    expect(await sprintCounts(gateway, "o", "p", "P\\S", [])).toEqual({ byCategory: {}, total: 0 });
  });

  it.each([401, 403])("a %i is a typed refusal", async (status) => {
    const { gateway } = makeGateway(() => ({ status, body: { message: "no" } }));
    await expect(sprintCounts(gateway, "o", "p", "P\\S", areas)).rejects.toBeInstanceOf(
      AnalyticsRefused,
    );
  });

  it("another failure is not a refusal", async () => {
    const { gateway } = makeGateway(() => ({ status: 400, body: { message: "bad" } }));
    const e = await sprintCounts(gateway, "o", "p", "P\\S", areas).catch((x: unknown) => x);
    expect(e).not.toBeInstanceOf(AnalyticsRefused);
    expect(e).toBeInstanceOf(Error);
  });
});
