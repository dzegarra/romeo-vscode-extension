import { describe, expect, it } from "vitest";
import { capacityTone } from "./capacityTone.ts";

describe("capacityTone (051/FR-005)", () => {
  it("fits below the capacity, 0 included", () => {
    expect(capacityTone({ planned: 0, capacity: 10 })).toBe("fits");
    expect(capacityTone({ planned: 6, done: 2, capacity: 10 })).toBe("fits");
  });
  it("is full when the total equals the capacity", () => {
    expect(capacityTone({ planned: 5, done: 3, capacity: 8 })).toBe("full");
    expect(capacityTone({ planned: 0.1 + 0.2, capacity: 0.3 })).toBe("full");
  });
  it("has no tone over, with done counted", () => {
    expect(capacityTone({ planned: 6, done: 3, capacity: 8 })).toBeUndefined();
  });
  it("has no tone for past, estimated, no capacity or neverOver", () => {
    expect(capacityTone({ planned: 2, capacity: 10, past: true })).toBeUndefined();
    expect(capacityTone({ planned: 2, capacity: 10, estimated: true })).toBeUndefined();
    expect(capacityTone({ planned: 0, capacity: 0 })).toBeUndefined();
    expect(capacityTone({ planned: 2, capacity: 10, neverOver: true })).toBeUndefined();
  });
});
