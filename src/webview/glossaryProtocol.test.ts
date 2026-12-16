import { describe, expect, it } from "vitest";
import { MAX_NAME, MAX_TEXT, parseGlossaryMessage } from "./glossaryProtocol";

describe("page messages of the Glossary are validated by the host (030 T003)", () => {
  it("accepts the known messages and returns them", () => {
    for (const m of [
      { type: "ready" },
      { type: "loadAllTypes" },
      { type: "refresh" },
      { type: "signIn" },
      { type: "chooseProject" },
      { type: "loadType", name: "Bug" },
      { type: "copy", text: "System.State" },
    ])
      expect(parseGlossaryMessage(m), JSON.stringify(m)).toEqual(m);
  });

  it("drops extra properties and rejects malformed or unknown messages", () => {
    expect(parseGlossaryMessage({ type: "ready", x: 1 })).toEqual({ type: "ready" });
    for (const m of [
      null,
      "ready",
      {},
      { type: "nope" },
      { type: "chooseTeams" },
      { type: "pickType", name: "Bug" },
      { type: "model" },
      { type: "loadType" },
      { type: "loadType", name: "" },
      { type: "loadType", name: 3 },
      { type: "loadType", name: "x".repeat(MAX_NAME + 1) },
      { type: "copy" },
      { type: "copy", text: "" },
      { type: "copy", text: 5 },
      { type: "copy", text: "x".repeat(MAX_TEXT + 1) },
    ])
      expect(parseGlossaryMessage(m), JSON.stringify(m)).toBeUndefined();
  });
});
