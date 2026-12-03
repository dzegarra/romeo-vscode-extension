import { describe, expect, it } from "vitest";
import { parseBranchFacts } from "./hygiene";

describe("parseBranchFacts", () => {
  it("reads the upstream tracking and the commit date", () => {
    const facts = parseBranchFacts(
      "feature/a\t[gone]\t1700000000\nfeature/b\t[ahead 1]\t1700000100\nfeature/c\t\t\n",
    );
    expect(facts.get("feature/a")).toEqual({ upstreamGone: true, lastCommitAt: 1700000000000 });
    expect(facts.get("feature/b")).toEqual({ upstreamGone: false, lastCommitAt: 1700000100000 });
    expect(facts.get("feature/c")).toEqual({ upstreamGone: false, lastCommitAt: undefined });
  });
});
