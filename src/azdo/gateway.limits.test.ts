import { describe, expect, it } from "vitest";
import { makeGateway } from "../../test/support/fakeGateway";

const get = (path = "/_apis/x") => ({
  org: "example-org",
  method: "GET" as const,
  path,
  apiVersion: "7.1",
});

describe("gateway: limits and throttling (006/FR-004, SC-004, API-LIM-1)", () => {
  it("runs at most 6 requests at the same time per organization", async () => {
    let inFlight = 0;
    let max = 0;
    const releases: (() => void)[] = [];
    const { gateway } = makeGateway([], {
      fetch: (() => {
        inFlight++;
        max = Math.max(max, inFlight);
        return new Promise<Response>((resolve) =>
          releases.push(() => {
            inFlight--;
            resolve(new Response("{}"));
          }),
        );
      }) as unknown as typeof fetch,
    });
    const all = Promise.all(Array.from({ length: 10 }, () => gateway.json(get())));
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 0));
      releases.shift()?.();
    }
    while (releases.length > 0) {
      await new Promise((r) => setTimeout(r, 0));
      releases.shift()?.();
    }
    await all;
    expect(max).toBe(6);
  });

  it("Retry-After pauses every request to that organization until the time passed", async () => {
    const { gateway, sleeps, now } = makeGateway([
      { body: {}, headers: { "Retry-After": "20" } },
      { body: {} },
    ]);
    const changes: (number | undefined)[] = [];
    gateway.onThrottleChange((s) => changes.push(s.until));
    const t0 = now();
    await gateway.json(get("/_apis/a"));
    expect(gateway.throttledUntil("example-org")).toBe(t0 + 20_000);
    expect(gateway.throttledUntil("other-org")).toBeUndefined();
    await gateway.json(get("/_apis/b"));
    expect(sleeps).toEqual([20_000]);
    expect(changes).toEqual([t0 + 20_000]);
  });

  it("a pause from another window (006 FR-016) holds the requests until that time", async () => {
    const { gateway, sleeps, now } = makeGateway([{ body: {} }]);
    const changes: (number | undefined)[] = [];
    gateway.onThrottleChange((s) => changes.push(s.until));
    gateway.pauseUntil("example-org", now() - 1); // already passed: nothing
    expect(gateway.throttledUntil("example-org")).toBeUndefined();
    gateway.pauseUntil("example-org", now() + 15_000);
    await gateway.json(get());
    expect(sleeps).toEqual([15_000]);
    expect(changes).toEqual([expect.any(Number)]);
  });

  it("429 without Retry-After backs off 30 s, then retries the read once", async () => {
    const { gateway, sleeps, calls } = makeGateway([{ status: 429 }, { body: { ok: true } }]);
    await expect(gateway.json(get())).resolves.toEqual({ ok: true });
    expect(sleeps).toEqual([30_000]);
    expect(calls).toHaveLength(2);
  });

  it("low X-RateLimit-Remaining slows down until the reset (at most 60 s)", async () => {
    const { gateway, now } = makeGateway([
      {
        body: {},
        headers: {
          "X-RateLimit-Limit": "200",
          "X-RateLimit-Remaining": "5",
          "X-RateLimit-Reset": "9999999999",
        },
      },
    ]);
    const t0 = now();
    await gateway.json(get());
    expect(gateway.throttledUntil("example-org")).toBe(t0 + 60_000);
  });
});
