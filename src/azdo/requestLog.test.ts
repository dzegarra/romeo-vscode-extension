import { describe, expect, it } from "vitest";
import { makeGateway } from "../../test/support/fakeGateway";
import { withFeature } from "./feature";
import {
  RequestLog,
  BODY_LIMIT,
  byteLength,
  cutBody,
  formatBodyLines,
  formatCacheLine,
  formatLogLine,
  formatRequestLine,
  formatStepLine,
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
        "bytes",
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

  it("writes requests and cache hits, and nothing without a writer", () => {
    const log = new RequestLog();
    log.add(rec());
    const seen: RequestRecord[] = [];
    log.setWriter((r) => seen.push(r));
    log.cacheHit("sidebar");
    log.add(rec());
    expect(seen).toHaveLength(2);
    expect(seen[0]!.fromCache).toBe(true);
    log.setWriter(undefined);
    log.add(rec());
    expect(seen).toHaveLength(2);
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

describe("sizes, cache lines, steps and bodies (037)", () => {
  it("a request line has the answer's size in UTF-8 bytes (FR-012)", async () => {
    const { gateway } = makeGateway([{ body: { v: "é" } }]);
    const lines: string[] = [];
    gateway.log.setWriter((r) => lines.push(formatRequestLine(r)));
    const text = JSON.stringify({ v: "é" });
    await gateway.json({ org: "o", method: "GET", path: "/o/_apis/x", apiVersion: "7.1" });
    expect(byteLength(text)).toBe(text.length + 1);
    expect(lines[0]).toContain(` ${byteLength(text)} B `);
  });

  it("a cache line has time, feature, ids count, path and source (FR-013)", () => {
    const log = new RequestLog();
    const lines: string[] = [];
    log.setWriter((r) => lines.push(formatLogLine(r)));
    log.cacheHit("details", 0, { source: "disk", ids: 3, path: "workitem" });
    log.cacheHit("details", 0);
    expect(lines[0]).toMatch(
      /^\[\d\d:\d\d:\d\d\.\d{3}\] cache {2}details {2}3 ids {2}workitem {2}from disk$/,
    );
    expect(lines[1]).toContain("from memory");
    expect(
      formatCacheLine({
        time: 0,
        method: "",
        url: "",
        status: 200,
        durationMs: 0,
        feature: "f",
        rateLimit: {},
        fromCache: true,
        cache: { source: "shared record" },
      }),
    ).toContain("from shared record");
  });

  it("step lines are built only while a step writer is set (FR-013)", () => {
    const log = new RequestLog();
    let built = 0;
    log.step(() => (built++, "x"));
    expect(built).toBe(0);
    const out: string[] = [];
    log.setStepWriter((l) => out.push(l));
    log.step(() => (built++, "saved copy loaded: 4 items, 2 min old"), 0);
    expect(built).toBe(1);
    expect(out[0]).toBe(formatStepLine("saved copy loaded: 4 items, 2 min old", 0));
    expect(out[0]).toMatch(/\] data {2}saved copy loaded/);
  });

  it("bodies are cut at 4 KB (FR-014)", () => {
    expect(cutBody("short")).toBe("short");
    const cut = cutBody("a".repeat(BODY_LIMIT + 10));
    expect(cut.startsWith("a".repeat(BODY_LIMIT))).toBe(true);
    expect(cut).toContain("10 more bytes");
    expect(formatBodyLines({ body: "b", answer: "c" })).toEqual(["  body: b", "  answer: c"]);
  });

  it("the default log holds no title, name or query value, with or without cache and step lines (FR-016)", async () => {
    const { gateway } = makeGateway([{ body: { title: "Secret title" } }]);
    const lines: string[] = [];
    gateway.log.setWriter((r) => lines.push(formatLogLine(r)));
    gateway.log.setStepWriter((l) => lines.push(l));
    await gateway.json({
      org: "o",
      method: "GET",
      path: "/o/_apis/x",
      apiVersion: "7.1",
      query: { name: "Secret name" },
      body: { title: "Secret body" },
    });
    gateway.log.cacheHit("details", 0, { source: "disk", ids: 1, path: "workitem" });
    gateway.log.step(() => "change check: 0 items changed, 0 links changed");
    expect(lines).toHaveLength(3);
    const text = lines.join("\n");
    for (const secret of ["Secret", "secret-token-value-123", "Bearer"])
      expect(text).not.toContain(secret);
  });

  it("with bodies on, the body and the answer follow the response line, never a header (FR-014)", async () => {
    const { gateway } = makeGateway([{ body: { title: "Answer title" } }]);
    const lines: string[] = [];
    gateway.log.setWriter((r) => lines.push(formatRequestLine(r)));
    gateway.log.setDetailWriter((l) => lines.push(...l));
    await gateway.json({
      org: "o",
      method: "POST",
      path: "/o/_apis/x",
      apiVersion: "7.1",
      body: { title: "Body title" },
    });
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain("POST 200");
    expect(lines[1]).toBe('  body: {"title":"Body title"}');
    expect(lines[2]).toBe('  answer: {"title":"Answer title"}');
    expect(lines.join("\n")).not.toContain("secret-token-value-123");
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

  it("an ordinary request writes only its normal line: no body, no query value, no token", async () => {
    const written: string[] = [];
    const { gateway } = makeGateway([{ body: { value: [] } }]);
    gateway.log.setWriter((r) => written.push(formatRequestLine(r)));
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
