import { describe, expect, it } from "vitest";
import { makeGateway } from "../../test/support/fakeGateway";
import { withFeature } from "./feature";
import {
  RequestLog,
  formatAnalyticsLines,
  formatRequestLine,
  shortenUrl,
  type RequestRecord,
} from "./requestLog";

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
        "host",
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

describe("request line in the Output channel", () => {
  const rec = (over: Partial<RequestRecord> = {}): RequestRecord => ({
    time: 0,
    method: "GET",
    url: "/o/p/_odata/v4.0-preview/WorkItems?$apply&api-version",
    host: "analytics.dev.azure.com",
    status: 401,
    durationMs: 212,
    feature: "sidebar",
    rateLimit: {},
    fromCache: false,
    ...over,
  });
  const clock = () => "14:03:22.118";

  it("is one line: time, method, status, duration, feature, host and path", () => {
    expect(formatRequestLine(rec(), clock)).toBe(
      "[14:03:22.118] GET 401 212 ms  sidebar  analytics.dev.azure.com/o/p/_odata/v4.0-preview/WorkItems?$apply&api-version",
    );
  });

  it("says network for status 0, and marks a throttle", () => {
    expect(formatRequestLine(rec({ status: 0 }), clock)).toContain("GET network 212 ms");
    expect(formatRequestLine(rec({ status: 404 }), clock)).toContain("GET 404 ");
    expect(formatRequestLine(rec({ rateLimit: { retryAfter: "30" } }), clock)).toContain(
      "throttled (wait 30)",
    );
  });

  it("writes real requests only, and nothing without a writer", () => {
    const log = new RequestLog();
    log.add(rec());
    const seen: RequestRecord[] = [];
    log.setWriter((r) => seen.push(r));
    log.cacheHit("sidebar");
    log.add(rec());
    expect(seen).toHaveLength(1);
    log.setWriter(undefined);
    log.add(rec());
    expect(seen).toHaveLength(1);
  });

  it("has the host and no token, title or query value (privacy)", async () => {
    const { gateway } = makeGateway([{ body: {} }]);
    const lines: string[] = [];
    gateway.log.setWriter((r) => lines.push(formatRequestLine(r)));
    await gateway.json({
      org: "example-org",
      method: "GET",
      path: "/_odata/v4.0-preview/WorkItems",
      apiVersion: "7.1",
      query: { $apply: "filter(Title eq 'Secret title')" },
    });
    expect(lines).toHaveLength(1);
    const line = lines[0]!;
    expect(line).toContain("dev.azure.com");
    expect(line).toContain("$apply");
    for (const secret of ["secret-token-value-123", "Bearer", "Secret title", "filter(", "7.1"])
      expect(line).not.toContain(secret);
  });
});

describe("the line of a request whose answer was not JSON", () => {
  it("has the host, the status and the note", async () => {
    const { gateway } = makeGateway([
      { status: 200, body: "<html>", headers: { "Content-Type": "text/html" } },
    ]);
    const lines: string[] = [];
    gateway.log.setWriter((r) => lines.push(formatRequestLine(r)));
    await gateway
      .json({
        org: "example-org",
        method: "GET",
        baseUrl: "https://analytics.dev.azure.com/example-org",
        path: "/p/_odata/v4.0-preview/WorkItems",
        apiVersion: "7.1",
        jsonOnly: true,
      })
      .catch(() => undefined);
    expect(lines[0]).toContain("analytics.dev.azure.com");
    expect(lines[0]).toContain(" 200 ");
    expect(lines[0]).toContain("(not JSON: text/html)");
  });
});

describe("Analytics diagnostics", () => {
  it("formatAnalyticsLines: the filter and the rows as received with the total", () => {
    expect(
      formatAnalyticsLines({
        filter: "filter(A eq 'x')/groupby((StateCategory))",
        rows: [
          { StateCategory: "Proposed", Count: 3 },
          { StateCategory: "In Progress", Count: "2" },
        ],
        total: 3,
      }),
    ).toEqual([
      "  filter: filter(A eq 'x')/groupby((StateCategory))",
      '  answer: [{"StateCategory":"Proposed","Count":3},{"StateCategory":"In Progress","Count":"2"}] total 3',
    ]);
  });

  it("detail writes nothing without a detail writer; wantsDetail follows the writer", () => {
    const log = new RequestLog();
    expect(log.wantsDetail).toBe(false);
    expect(() => log.detail(["x"])).not.toThrow();
    const out: string[] = [];
    log.setDetailWriter((l) => out.push(...l));
    expect(log.wantsDetail).toBe(true);
    log.detail(["a", "b"]);
    expect(out).toEqual(["a", "b"]);
    log.setDetailWriter(undefined);
    expect(log.wantsDetail).toBe(false);
    log.detail(["c"]);
    expect(out).toEqual(["a", "b"]);
  });

  it("a failing detail writer is swallowed", () => {
    const log = new RequestLog();
    log.setDetailWriter(() => {
      throw new Error("boom");
    });
    expect(() => log.detail(["x"])).not.toThrow();
  });

  it("an ordinary request writes only its normal line: no detail, no query value, no token", async () => {
    const written: string[] = [];
    const { gateway } = makeGateway([{ body: { value: [] } }]);
    gateway.log.setWriter((r) => written.push(formatRequestLine(r)));
    gateway.log.setDetailWriter((l) => written.push(...l));
    await gateway.json({
      org: "o",
      method: "GET",
      path: "/o/p/_apis/wit/workitems",
      query: { ids: "SECRET-QUERY-VALUE" },
      apiVersion: "7.1",
    });
    expect(written).toHaveLength(1);
    const text = written.join("\n");
    expect(text).not.toContain("SECRET-QUERY-VALUE");
    expect(text).not.toContain("secret-token-value-123");
  });
});
