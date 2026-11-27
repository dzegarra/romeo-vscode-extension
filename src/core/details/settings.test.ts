import { describe, expect, it } from "vitest";
import { normalizeDetailsSettings } from "./settings";

describe("normalizeDetailsSettings (012 T002)", () => {
  it("defaults", () => {
    expect(normalizeDetailsSettings({})).toEqual({
      designLinkHosts: ["figma.com"],
      beforeCompletionFields: [],
      beforeCompletionTags: [],
      confirmStateMove: "completedOrRemoved",
    });
  });

  it("an unknown confirmStateMove is completedOrRemoved", () => {
    expect(normalizeDetailsSettings({ confirmStateMove: "sometimes" }).confirmStateMove).toBe(
      "completedOrRemoved",
    );
    expect(normalizeDetailsSettings({ confirmStateMove: 3 }).confirmStateMove).toBe(
      "completedOrRemoved",
    );
    for (const m of ["never", "always", "completedOrRemoved"] as const)
      expect(normalizeDetailsSettings({ confirmStateMove: m }).confirmStateMove).toBe(m);
  });

  it("hosts are lower-cased, www. dropped, empty entries removed", () => {
    expect(
      normalizeDetailsSettings({
        designLinkHosts: ["WWW.Figma.com", "  ", "", "miro.com", "figma.com"],
      }).designLinkHosts,
    ).toEqual(["figma.com", "miro.com"]);
    expect(normalizeDetailsSettings({ designLinkHosts: [] }).designLinkHosts).toEqual([]);
  });

  it("non-string entries of the lists are dropped", () => {
    const s = normalizeDetailsSettings({
      designLinkHosts: ["Zeplin.io", 4, null],
      beforeCompletionFields: ["Custom.Review", 1, {}, ""],
      beforeCompletionTags: ["blocked", false],
    });
    expect(s.designLinkHosts).toEqual(["zeplin.io"]);
    expect(s.beforeCompletionFields).toEqual(["Custom.Review"]);
    expect(s.beforeCompletionTags).toEqual(["blocked"]);
  });

  it("a list that is not an array is the default", () => {
    const s = normalizeDetailsSettings({
      designLinkHosts: "figma.com",
      beforeCompletionTags: 3,
    });
    expect(s.designLinkHosts).toEqual(["figma.com"]);
    expect(s.beforeCompletionTags).toEqual([]);
  });
});
