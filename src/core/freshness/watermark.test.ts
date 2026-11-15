import { describe, expect, it } from "vitest";
import { Watermarks } from "./watermark";

describe("Watermarks (006 FR-007)", () => {
  it("has no watermark before the first answer: the first cycle is a full one", () => {
    expect(new Watermarks().get("my-work:P\\S1")).toBeUndefined();
  });

  it("the next 'changed since' is the server's asOf of the previous answer", () => {
    const w = new Watermarks();
    w.record("my-work:P\\S1", "2026-11-14T10:00:00.123Z");
    expect(w.get("my-work:P\\S1")).toBe("2026-11-14T10:00:00.123Z");
    w.record("my-work:P\\S1", "2026-11-14T10:02:00.456Z");
    expect(w.get("my-work:P\\S1")).toBe("2026-11-14T10:02:00.456Z");
  });

  it("keeps one watermark per query shape", () => {
    const w = new Watermarks();
    w.record("a", "2026-11-14T10:00:00.000Z");
    w.record("b", "2026-11-14T11:00:00.000Z");
    expect(w.get("a")).toBe("2026-11-14T10:00:00.000Z");
    expect(w.get("b")).toBe("2026-11-14T11:00:00.000Z");
  });

  it("never moves back: an older asOf from a slow answer is ignored", () => {
    const w = new Watermarks();
    w.record("a", "2026-11-14T10:05:00.000Z");
    w.record("a", "2026-11-14T10:01:00.000Z");
    expect(w.get("a")).toBe("2026-11-14T10:05:00.000Z");
  });

  it("a full refresh resets one shape or all of them", () => {
    const w = new Watermarks();
    w.record("a", "2026-11-14T10:00:00.000Z");
    w.record("b", "2026-11-14T11:00:00.000Z");
    w.reset("a");
    expect(w.get("a")).toBeUndefined();
    expect(w.get("b")).toBeDefined();
    w.reset();
    expect(w.get("b")).toBeUndefined();
  });
});
