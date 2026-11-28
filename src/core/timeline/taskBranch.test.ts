import { describe, expect, it } from "vitest";
import { branchKey } from "../branches/key";
import { known } from "../sidebar/inputs";
import { branchForTask } from "./taskBranch";

const card = (branchRefs: { repoId: string; branch: string }[]) => ({
  id: 1,
  rows: [{ id: 2 }] as never,
  branchRefs,
});
const exists = (...b: { repoId: string; branch: string }[]) =>
  known(Object.fromEntries(b.map((x) => [branchKey(x.repoId, x.branch), true])), "x");
const a = { repoId: "R", branch: "a" };
const b = { repoId: "R", branch: "b" };

describe("branchForTask", () => {
  it("gives the single linked branch the server has, for the task or its card", () => {
    expect(branchForTask([card([a])], 2, exists(a))).toEqual(a);
    expect(branchForTask([card([a])], 1, exists(a))).toEqual(a);
  });
  it("counts only branches that exist", () => {
    expect(branchForTask([card([a, b])], 2, exists(b))).toEqual(b);
  });
  it("gives none for no branch, several, an unknown task or unknown existence", () => {
    expect(branchForTask([card([])], 2, exists())).toBeUndefined();
    expect(branchForTask([card([a, b])], 2, exists(a, b))).toBeUndefined();
    expect(branchForTask([card([a])], 9, exists(a))).toBeUndefined();
    expect(branchForTask([card([a])], 2, { status: "unknown" })).toBeUndefined();
  });
});
