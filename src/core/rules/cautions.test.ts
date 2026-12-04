import { describe, expect, it } from "vitest";
import { ageCaution, prCautions, sizeCaution, type CautionInput } from "./cautions";

const WEEK = ["monday", "tuesday", "wednesday", "thursday", "friday"];
// Monday 2026-11-02 and Monday 2026-11-16, local time: ten working days apart.
const START = new Date(2026, 10, 2, 9).toISOString();
const NOW = new Date(2026, 10, 16, 9).getTime();

describe("sizeCaution (MYPR-CAUTION-2)", () => {
  it("names the files and the rule above the limit", () => {
    expect(sizeCaution({ files: 42, capped: false }, 30)).toEqual({
      kind: "size",
      text: "42 files · team rule: keep PRs small, at most 30",
    });
    expect(sizeCaution({ files: 100, capped: true }, 30)?.text).toBe(
      "100+ files · team rule: keep PRs small, at most 30",
    );
  });
  it("is silent within the limit, with the rule off or the count not read", () => {
    expect(sizeCaution({ files: 30, capped: false }, 30)).toBeUndefined();
    expect(sizeCaution({ files: 80, capped: false }, 0)).toBeUndefined();
    expect(sizeCaution(undefined, 30)).toBeUndefined();
  });
});

describe("ageCaution (MYPR-CAUTION-1)", () => {
  it("counts working days only", () => {
    expect(ageCaution(START, NOW, WEEK, 5)?.text).toBe(
      "Published 10 working days ago · team rule: keep PRs short-lived, at most 5",
    );
    expect(ageCaution(START, NOW, WEEK, 10)).toBeUndefined();
  });
  it("is silent with the rule off or an unknown start", () => {
    expect(ageCaution(START, NOW, WEEK, 0)).toBeUndefined();
    expect(ageCaution(undefined, NOW, WEEK, 5)).toBeUndefined();
  });
});

describe("prCautions", () => {
  const base: CautionInput = {
    status: "active",
    isDraft: false,
    mine: true,
    publishedAt: START,
    size: { files: 50, capped: false },
    now: NOW,
    workingDays: WEEK,
    maxOpenDays: 5,
    maxFilesChanged: 30,
  };
  it("gives the age then the size of an active PR", () => {
    expect(prCautions(base).map((c) => c.kind)).toEqual(["age", "size"]);
  });
  it("gives the size only on a PR that is not the user's", () => {
    expect(prCautions({ ...base, mine: false }).map((c) => c.kind)).toEqual(["size"]);
  });
  it("gives no age to a draft", () => {
    expect(prCautions({ ...base, isDraft: true }).map((c) => c.kind)).toEqual(["size"]);
  });
  it("gives nothing for a PR that is not active or with every rule off", () => {
    expect(prCautions({ ...base, status: "completed" })).toEqual([]);
    expect(prCautions({ ...base, maxOpenDays: 0, maxFilesChanged: 0 })).toEqual([]);
  });
});
