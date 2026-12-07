import { describe, expect, it } from "vitest";
import { displayOf, identityOf, planEstimate, sameIdentity } from "./assignPlan";

describe("identities", () => {
  it("takes the sign-in name, else the display name", () => {
    expect(identityOf({ uniqueName: "ann@x", displayName: "Ann" })).toBe("ann@x");
    expect(identityOf({ displayName: "Ann" })).toBe("Ann");
    expect(identityOf(undefined)).toBeUndefined();
    expect(displayOf({ uniqueName: "ann@x", displayName: "Ann" })).toBe("Ann");
    expect(sameIdentity("ANN@x", "ann@x")).toBe(true);
    expect(sameIdentity(undefined, "ann@x")).toBe(false);
  });
});

describe("planEstimate (035/FR-016)", () => {
  it("adds the field behind test /rev and reverts to the old value", () => {
    const plan = planEstimate({ id: 1, rev: 4, field: "F.Effort", old: 3, value: 5 });
    const step = plan.steps[0]!;
    expect(step.request.ops).toEqual([
      { op: "test", path: "/rev", value: 4 },
      { op: "add", path: "/fields/F.Effort", value: 5 },
    ]);
    expect(step.revert).toEqual([{ op: "add", path: "/fields/F.Effort", value: 3 }]);
    expect(step.line).toMatchObject({ old: "3", new: "5", estimate: { from: 3, to: 5 } });
  });

  it("an empty value removes the field; a new one reverts by removing", () => {
    const empty = planEstimate({ id: 1, rev: 4, field: "F.Effort", old: 3, value: null });
    expect(empty.steps[0]!.request.ops[1]).toEqual({ op: "remove", path: "/fields/F.Effort" });
    expect(empty.steps[0]!.line.estimate).toEqual({ from: 3 });
    const fresh = planEstimate({ id: 1, rev: 4, field: "F.Effort", value: 2 });
    expect(fresh.steps[0]!.revert).toEqual([{ op: "remove", path: "/fields/F.Effort" }]);
  });

  it("refuses a negative number and no change", () => {
    expect(planEstimate({ id: 1, rev: 4, field: "F", value: -1 }).refusal).toBeDefined();
    expect(planEstimate({ id: 1, rev: 4, field: "F", old: 3, value: 3 }).refusal).toBeDefined();
    expect(planEstimate({ id: 1, rev: 4, field: "F", value: null }).refusal).toBeDefined();
  });
});
