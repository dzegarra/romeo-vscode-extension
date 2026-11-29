import { describe, expect, it } from "vitest";
import { DAY_MS, HOUR_MS, expiresAt, isExpired, ttlOf } from "./expiry";

describe("expiry", () => {
  it("a photo lasts 7 days, no photo 1 day, a failed read 1 hour", () => {
    expect(ttlOf("photo")).toBe(7 * DAY_MS);
    expect(ttlOf("none")).toBe(DAY_MS);
    expect(ttlOf("failed")).toBe(HOUR_MS);
  });
  it("expiresAt adds the ttl", () => {
    expect(expiresAt("none", 1000)).toBe(1000 + DAY_MS);
  });
  it("isExpired is true from the expiry moment on", () => {
    const readAt = 5000;
    expect(isExpired("photo", readAt, readAt + 7 * DAY_MS - 1)).toBe(false);
    expect(isExpired("photo", readAt, readAt + 7 * DAY_MS)).toBe(true);
    expect(isExpired("failed", readAt, readAt + HOUR_MS - 1)).toBe(false);
    expect(isExpired("failed", readAt, readAt + HOUR_MS)).toBe(true);
  });
  it("a read from the future (clock change) is expired", () => {
    expect(isExpired("photo", 10_000, 0)).toBe(true);
  });
});
