import { describe, expect, it } from "vitest";
import { retargetNote } from "./retarget";
import { prNotes } from "./notes";
import { pullRequest } from "../sidebar/testing/facts";

const pr = { repoId: "R1", status: "active", targetBranch: "feature/a" };
const merged = { id: 41, repoId: "r1", sourceBranch: "feature/a", status: "completed" };

describe("retargetNote (020 FR-003, API-PR-11)", () => {
  it("says so when a completed PR of the repository had the target as its source", () => {
    expect(retargetNote(pr, "main", [merged])).toEqual({
      kind: "merged",
      target: "feature/a",
      byPr: 41,
      base: "main",
    });
  });
  it("says so when the target branch is known not to exist", () => {
    expect(retargetNote(pr, "main", [], false)).toEqual({
      kind: "gone",
      target: "feature/a",
      base: "main",
    });
  });
  it("is none when the target is the base", () => {
    expect(retargetNote({ ...pr, targetBranch: "main" }, "main", [merged])).toBeUndefined();
  });
  it("is none when the base is unknown (constitution II)", () => {
    expect(retargetNote(pr, undefined, [merged], false)).toBeUndefined();
  });
  it("is none when existence is unknown and nothing was completed", () => {
    expect(retargetNote(pr, "main", [])).toBeUndefined();
    expect(retargetNote(pr, "main", [], true)).toBeUndefined();
  });
  it("ignores another repository, an active or abandoned PR, and another source", () => {
    expect(retargetNote(pr, "main", [{ ...merged, repoId: "r2" }])).toBeUndefined();
    expect(retargetNote(pr, "main", [{ ...merged, status: "active" }])).toBeUndefined();
    expect(retargetNote(pr, "main", [{ ...merged, status: "abandoned" }])).toBeUndefined();
    expect(retargetNote(pr, "main", [{ ...merged, sourceBranch: "x" }])).toBeUndefined();
  });
  it("is none on a closed PR or one with no known target", () => {
    expect(retargetNote({ ...pr, status: "completed" }, "main", [merged])).toBeUndefined();
    expect(retargetNote({ repoId: "r1", status: "active" }, "main", [merged])).toBeUndefined();
  });
});

describe("prNotes", () => {
  const src = {
    behindOf: () => ({ count: 2, target: "feature/a" }),
    defaultBranch: () => "main",
  };
  it("gives both notes for my active PR", () => {
    const mine = pullRequest({ id: 1, repoId: "r1", targetBranch: "feature/a" });
    const done = pullRequest({
      id: 2,
      repoId: "r1",
      status: "completed",
      sourceBranch: "feature/a",
    });
    const n = prNotes(mine, [mine, done], src);
    expect(n.behind).toEqual({ count: 2, target: "feature/a" });
    expect(n.retarget?.base).toBe("main");
  });
  it("targetExists false (target branch gone) gives the gone note; true or unknown none", () => {
    const mine = pullRequest({ id: 1, repoId: "r1", targetBranch: "feature/a" });
    const gone = prNotes(mine, [mine], { ...src, targetExists: () => false });
    expect(gone.retarget).toEqual({ kind: "gone", target: "feature/a", base: "main" });
    expect(prNotes(mine, [mine], { ...src, targetExists: () => true }).retarget).toBeUndefined();
    expect(
      prNotes(mine, [mine], { ...src, targetExists: () => undefined }).retarget,
    ).toBeUndefined();
    expect(prNotes(mine, [mine], src).retarget).toBeUndefined();
  });
  it("gives none for someone else's or a closed PR", () => {
    expect(prNotes(pullRequest({ mine: false }), [], src)).toEqual({});
    expect(prNotes(pullRequest({ status: "completed" }), [], src)).toEqual({});
  });
});
