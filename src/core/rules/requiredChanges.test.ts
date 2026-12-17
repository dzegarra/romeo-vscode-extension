import { describe, expect, it } from "vitest";
import {
  changedPath,
  globMatches,
  globScope,
  requiredChangeWarning,
  requiredChangeWarnings,
} from "./requiredChanges";

const RC = { name: "build notes", paths: "build-notes/*-notes.md", skipLabel: "no-build-notes" };

describe("globMatches", () => {
  it("keeps * inside a folder", () => {
    expect(globMatches("build-notes/*-notes.md", "/build-notes/1.2-notes.md")).toBe(true);
    expect(globMatches("build-notes/*-notes.md", "build-notes/old/1.2-notes.md")).toBe(false);
  });
  it("crosses folders with **", () => {
    expect(globMatches("**/CHANGELOG.md", "/a/b/CHANGELOG.md")).toBe(true);
    expect(globMatches("**/CHANGELOG.md", "CHANGELOG.md")).toBe(true);
    expect(globMatches("docs/**", "docs/a/b.md")).toBe(true);
    expect(globMatches("CHANGELOG.md", "src/CHANGELOG.md")).toBe(false);
  });
  it("takes dots literally", () => {
    expect(globMatches("CHANGELOG.md", "CHANGELOGxmd")).toBe(false);
  });
});

describe("globScope", () => {
  it("is the folder before the first wildcard", () => {
    expect(globScope("build-notes/*-notes.md")).toBe("/build-notes");
    expect(globScope("a/b/**/x.md")).toBe("/a/b");
    expect(globScope("CHANGELOG.md")).toBe("/");
    expect(globScope("**/x.md")).toBe("/");
  });
});

describe("changedPath", () => {
  it("uses item.path, then originalPath, without the leading slash", () => {
    expect(changedPath({ item: { path: "/a/b.md" } })).toBe("a/b.md");
    expect(changedPath({ item: { path: null }, originalPath: "/a/c.md" })).toBe("a/c.md");
  });
});

describe("requiredChangeWarning", () => {
  it("warns with the add-label action when nothing matches and no label", () => {
    expect(requiredChangeWarning(RC, ["src/a.ts"], ["other"], true)).toEqual({
      rule: "requiredChanges",
      subject: "build notes",
      text: 'No build notes change (build-notes/*-notes.md) nor the label "no-build-notes"',
      severity: "warning",
      concern: "pr",
      action: { addLabel: "no-build-notes" },
    });
  });
  it("is clear with a matching change or the label (any case)", () => {
    expect(requiredChangeWarning(RC, ["build-notes/1-notes.md"], [], true)).toBeUndefined();
    expect(requiredChangeWarning(RC, [], ["No-Build-Notes"], true)).toBeUndefined();
  });
  it("is silent for unread input and for a repository without such files", () => {
    expect(requiredChangeWarning(RC, undefined, [], true)).toBeUndefined();
    expect(requiredChangeWarning(RC, [], undefined, true)).toBeUndefined();
    expect(requiredChangeWarning(RC, [], [], undefined)).toBeUndefined();
    expect(requiredChangeWarning(RC, [], [], false)).toBeUndefined();
  });
  it("collects one warning per entry", () => {
    const other = { name: "changelog", paths: "CHANGELOG.md", skipLabel: "no-changelog" };
    const w = requiredChangeWarnings([RC, other], [], [], (rc) => rc === RC);
    expect(w).toHaveLength(1);
  });
});
