import { describe, expect, it } from "vitest";
import { makeGateway } from "../../test/support/fakeGateway";
import { isAzdoError } from "./errors";

const base = { org: "example-org", path: "/_apis/x", apiVersion: "7.1" };

describe("gateway: retries (006/FR-010)", () => {
  it("a GET answering 5xx is retried once after a short wait", async () => {
    const { gateway, calls, sleeps } = makeGateway([{ status: 503 }, { body: { ok: 1 } }]);
    await expect(gateway.json({ ...base, method: "GET" })).resolves.toEqual({ ok: 1 });
    expect(calls).toHaveLength(2);
    expect(sleeps).toEqual([1000]);
  });

  it("a second 5xx fails", async () => {
    const { gateway, calls } = makeGateway([{ status: 500 }, { status: 502 }]);
    await expect(gateway.json({ ...base, method: "GET" })).rejects.toSatisfy((e) =>
      isAzdoError(e, "http"),
    );
    expect(calls).toHaveLength(2);
  });

  it("a POST or PATCH write is never retried", async () => {
    for (const method of ["POST", "PATCH"] as const) {
      const { gateway, calls } = makeGateway([{ status: 503 }, { body: {} }]);
      await expect(gateway.json({ ...base, method, body: {} })).rejects.toSatisfy((e) =>
        isAzdoError(e, "http"),
      );
      expect(calls).toHaveLength(1);
    }
  });

  it("a wiql POST counts as a read", async () => {
    const { gateway, calls } = makeGateway([{ status: 503 }, { body: { workItems: [] } }]);
    await gateway.json({
      ...base,
      method: "POST",
      path: "/p/_apis/wit/wiql",
      read: true,
      body: { query: "x" },
    });
    expect(calls).toHaveLength(2);
  });
});
