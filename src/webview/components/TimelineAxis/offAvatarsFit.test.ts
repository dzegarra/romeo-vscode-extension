import { describe, expect, it } from "vitest";
import { offAvatarsFit } from "./TimelineAxis.tsx";

// 016 T031: 20 px avatars overlapping by 2 px: 4 + 20 + 18 * (k - 1) + (pill - 2).
describe("offAvatarsFit", () => {
  it("shows everyone from 24 / 42 / 60 px for 1 / 2 / 3 people", () => {
    expect(offAvatarsFit(1, 24)).toBe(1);
    expect(offAvatarsFit(2, 42)).toBe(2);
    expect(offAvatarsFit(3, 60)).toBe(3);
    expect(offAvatarsFit(1, 23)).toBe(0);
    expect(offAvatarsFit(2, 41)).toBe(1);
    expect(offAvatarsFit(3, 59)).toBe(2);
  });
  it("keeps 1 / 2 / 3 avatars and the pill from 38 / 56 / 74 px", () => {
    expect(offAvatarsFit(5, 74)).toBe(3);
    expect(offAvatarsFit(5, 73)).toBe(2);
    expect(offAvatarsFit(5, 56)).toBe(2);
    expect(offAvatarsFit(5, 55)).toBe(1);
    expect(offAvatarsFit(5, 38)).toBe(1);
  });
  it("shows only the count below 38 px for two or more people", () => {
    expect(offAvatarsFit(2, 37)).toBe(0);
    expect(offAvatarsFit(5, 37)).toBe(0);
    expect(offAvatarsFit(5, 0)).toBe(0);
  });
  it("widens the pill by 6 px from +10", () => {
    // 13 people: 3 shown leaves +10.
    expect(offAvatarsFit(13, 80)).toBe(3);
    expect(offAvatarsFit(13, 79)).toBe(2);
    expect(offAvatarsFit(13, 62)).toBe(2);
    expect(offAvatarsFit(13, 61)).toBe(1);
    expect(offAvatarsFit(13, 44)).toBe(1);
    expect(offAvatarsFit(13, 43)).toBe(0);
  });
});
