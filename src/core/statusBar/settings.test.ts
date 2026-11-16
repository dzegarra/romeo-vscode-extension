import { describe, expect, it } from "vitest";
import { normalizeStatusBarSettings } from "./settings";

describe("normalizeStatusBarSettings (011 T002)", () => {
  it("defaults", () => {
    expect(normalizeStatusBarSettings({})).toEqual({
      enabled: true,
      label: "id",
      maxItems: 3,
    });
  });

  it("valid values are kept", () => {
    expect(
      normalizeStatusBarSettings({
        enabled: false,
        label: "idAndTitle",
        maxItems: 5,
      }),
    ).toEqual({
      enabled: false,
      label: "idAndTitle",
      maxItems: 5,
    });
  });

  it("a maxItems that is not an integer >= 1 is 3", () => {
    for (const bad of [0, -2, 2.5, "4", null, NaN, Infinity])
      expect(
        normalizeStatusBarSettings({ maxItems: bad }).maxItems,
        String(bad),
      ).toBe(3);
  });

  it("an unknown label is id", () => {
    expect(normalizeStatusBarSettings({ label: "title" }).label).toBe("id");
  });
});
