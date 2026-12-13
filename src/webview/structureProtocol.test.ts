import { describe, expect, it } from "vitest";
import { MAX_ID, parseStructureMessage } from "./structureProtocol";

describe("page messages of the project structure are validated by the host (049 T007)", () => {
  it("accepts the known messages and returns them", () => {
    for (const m of [
      { type: "ready" },
      { type: "refresh" },
      { type: "openLink", target: "projectIterations" },
      { type: "openLink", target: "projectAreas" },
      { type: "openLink", target: "teamIterations", teamId: "t1" },
      { type: "openLink", target: "teamAreas", teamId: "t1" },
    ])
      expect(parseStructureMessage(m), JSON.stringify(m)).toEqual(m);
  });

  it("drops extra properties", () => {
    expect(parseStructureMessage({ type: "ready", x: 1 })).toEqual({ type: "ready" });
    expect(
      parseStructureMessage({ type: "openLink", target: "projectAreas", teamId: "t" }),
    ).toEqual({ type: "openLink", target: "projectAreas" });
  });

  it("rejects malformed or unknown messages", () => {
    for (const m of [
      null,
      "ready",
      {},
      { type: "nope" },
      { type: "model" },
      { type: "openLink" },
      { type: "openLink", target: "other" },
      { type: "openLink", target: "teamAreas" },
      { type: "openLink", target: "teamAreas", teamId: "" },
      { type: "openLink", target: "teamIterations", teamId: 3 },
      { type: "openLink", target: "teamIterations", teamId: "x".repeat(MAX_ID + 1) },
    ])
      expect(parseStructureMessage(m), JSON.stringify(m)).toBeUndefined();
  });
});
