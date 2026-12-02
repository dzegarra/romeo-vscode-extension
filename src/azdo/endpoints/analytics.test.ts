import { describe, expect, it, vi } from "vitest";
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

  it("an empty list of rows is a real answer: total 0", async () => {
    const { gateway } = makeGateway([{ body: { value: [] } }]);
    expect(await sprintCounts(gateway, "o", "p", "P\\S", [])).toEqual({ byCategory: {}, total: 0 });
  });

  it("asks for JSON only: no redirect followed", async () => {
    const { gateway, calls } = makeGateway([{ body: { value: [] } }]);
    await sprintCounts(gateway, "o", "p", "P\\S", []);
    expect(calls[0]!.init.redirect).toBe("manual");
  });

  describe("a failure that is not a refusal", () => {
    const cases: [string, Parameters<typeof makeGateway>[0]][] = [
      ["404", [{ status: 404, body: { message: "gone" } }]],
      [
        "500 after the one retry",
        [
          { status: 500, body: { message: "x" } },
          { status: 500, body: { message: "x" } },
        ],
      ],
      ["network", [{ networkError: true }]],
      [
        "HTML with 200",
        [{ status: 200, body: "<html>Sign in</html>", headers: { "Content-Type": "text/html" } }],
      ],
      [
        "invalid JSON with a JSON content type",
        [{ status: 200, body: "{nope", headers: { "Content-Type": "application/json" } }],
      ],
      ["no value", [{ body: {} }]],
      ["value not a list", [{ body: { value: "x" } }]],
      ["a redirect", [{ status: 302, headers: { Location: "https://login.example/" } }]],
    ];
    it.each(cases)("%s: throws, never AnalyticsRefused", async (_name, script) => {
      const { gateway } = makeGateway(script);
      const e = await sprintCounts(gateway, "o", "p", "P\\S", areas).catch((x: unknown) => x);
      expect(e).toBeInstanceOf(Error);
      expect(e).not.toBeInstanceOf(AnalyticsRefused);
    });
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

  describe("diagnose (opt-in diagnostics)", () => {
    it("gets the exact filter, the rows as received (StateCategory and Count only) and the total", async () => {
      const { gateway, calls } = makeGateway([
        {
          body: {
            value: [
              { StateCategory: "Proposed", Count: 3, "@odata.id": "x" },
              { StateCategory: "In Progress", Count: "4" },
              { StateCategory: "Completed", Count: 5, Other: 1 },
            ],
          },
        },
      ]);
      const seen: unknown[] = [];
      const c = await sprintCounts(gateway, "o", "p", "P\\S 1", areas, ["Task", "Bob's"], (d) =>
        seen.push(d),
      );
      expect(c.total).toBe(8);
      expect(seen).toEqual([
        {
          filter: calls[0]!.url.searchParams.get("$apply"),
          rows: [
            { StateCategory: "Proposed", Count: 3 },
            { StateCategory: "In Progress", Count: "4" },
            { StateCategory: "Completed", Count: 5 },
          ],
          total: 8,
        },
      ]);
      const filter = (seen[0] as { filter: string }).filter;
      expect(filter).toContain("Iteration/IterationPath eq 'P\\S 1'");
      expect(filter).toContain("startswith(Area/AreaPath,'P\\Team\\')");
      expect(filter).toContain("WorkItemType ne 'Task' and WorkItemType ne 'Bob''s'");
    });

    it.each<[string, Parameters<typeof makeGateway>[0]]>([
      ["401", () => ({ status: 401, body: {} })],
      ["500", () => ({ status: 500, body: { message: "x" } })],
      ["network", () => ({ networkError: true })],
      ["no list", [{ body: {} }]],
    ])("is not called on %s", async (_n, script) => {
      const { gateway } = makeGateway(script);
      const diagnose = vi.fn();
      await sprintCounts(gateway, "o", "p", "P\\S", areas, [], diagnose).catch(() => undefined);
      expect(diagnose).not.toHaveBeenCalled();
    });

    it("a throwing diagnose does not fail the count", async () => {
      const { gateway } = makeGateway([
        { body: { value: [{ StateCategory: "Proposed", Count: 2 }] } },
      ]);
      const c = await sprintCounts(gateway, "o", "p", "P\\S", areas, [], () => {
        throw new Error("boom");
      });
      expect(c).toEqual({ byCategory: { Proposed: 2 }, total: 2 });
    });
  });
});
