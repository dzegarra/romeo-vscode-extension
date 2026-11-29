import { describe, expect, it } from "vitest";
import { makeGateway } from "../../test/support/fakeGateway";
import { withFeature } from "./feature";
import { RequestLog, shortenUrl } from "./requestLog";

describe("request log (006/FR-001, SC-003)", () => {
  it("keeps the path and the names of the query parameters only", () => {
    expect(
      shortenUrl("https://dev.azure.com/o/p/_apis/wit/wiql?timePrecision=true&api-version=7.1"),
    ).toBe("/o/p/_apis/wit/wiql?timePrecision&api-version");
  });

  it("masks descriptors and the identity id of graph/descriptors (016/FR-007)", () => {
    const base = "https://vssps.dev.azure.com/o/_apis/graph";
    expect(shortenUrl(`${base}/Subjects/aad.AbC-d_1/avatars?size=medium&format=json`)).toBe(
      "/o/_apis/graph/Subjects/{descriptor}/avatars?size&format",
    );
    expect(shortenUrl(`${base}/descriptors/9f1c-22`)).toBe("/o/_apis/graph/descriptors/{id}");
    expect(shortenUrl("https://dev.azure.com/o/_apis/GraphProfile/MemberAvatars/msa.xyz")).toBe(
      "/o/_apis/GraphProfile/MemberAvatars/{descriptor}",
    );
    expect(shortenUrl("https://dev.azure.com/o/p/_apis/wit/wiql")).toBe("/o/p/_apis/wit/wiql");
  });

  it("records time, method, url, status, duration, feature, rate-limit headers and cost only", async () => {
    const { gateway } = makeGateway([
      {
        body: { value: [{ fields: { "System.Title": "Secret plan title" } }] },
        headers: {
          "X-RateLimit-Cost": "0.056",
          "X-RateLimit-Remaining": "190",
          "X-RateLimit-Limit": "200",
          "X-Other": "x",
        },
      },
    ]);
    await withFeature("sprint list", () =>
      gateway.json({
        org: "example-org",
        method: "POST",
        read: true,
        path: "/_apis/wit/workitemsbatch",
        apiVersion: "7.1",
        query: { secretQueryValue: "Secret plan title" },
        body: { ids: [1], note: "Secret plan title" },
      }),
    );
    const [record] = gateway.log.all();
    expect(Object.keys(record!).sort()).toEqual(
      [
        "cost",
        "durationMs",
        "feature",
        "fromCache",
        "method",
        "rateLimit",
        "status",
        "time",
        "url",
      ].sort(),
    );
    expect(record).toMatchObject({
      method: "POST",
      status: 200,
      feature: "sprint list",
      cost: 0.056,
      rateLimit: { remaining: "190", limit: "200" },
      url: "/example-org/_apis/wit/workitemsbatch?secretQueryValue&api-version",
    });
    const text = JSON.stringify(gateway.log.all());
    expect(text).not.toContain("secret-token");
    expect(text).not.toContain("Secret plan title");
  });

  it("a request outside withFeature is recorded as unnamed", async () => {
    const { gateway } = makeGateway([{ body: {} }]);
    await gateway.json({
      org: "o",
      method: "GET",
      path: "/_apis/x",
      apiVersion: "7.1",
    });
    expect(gateway.log.all()[0]!.feature).toBe("unnamed");
  });

  it("drops records older than an hour", () => {
    const log = new RequestLog(100, 1000);
    const r = {
      method: "GET",
      url: "/",
      status: 200,
      durationMs: 1,
      feature: "f",
      rateLimit: {},
      fromCache: false,
    };
    log.add({ ...r, time: 0 });
    log.add({ ...r, time: 2000 });
    expect(log.all().map((x) => x.time)).toEqual([2000]);
  });
});
