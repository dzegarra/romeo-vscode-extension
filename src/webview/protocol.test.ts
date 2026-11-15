import { describe, expect, it } from "vitest";
import { isPageMessage } from "./protocol";

describe("page messages are validated by the host (004 T014)", () => {
  it("accepts the known messages", () => {
    for (const m of [
      { type: "ready" },
      { type: "refresh" },
      { type: "open", id: 24 },
      { type: "copyLink", id: 24 },
      { type: "command", command: "ado.signIn" },
    ])
      expect(isPageMessage(m), JSON.stringify(m)).toBe(true);
  });

  it("refuses anything else", () => {
    for (const m of [
      null,
      "open",
      { type: "open" },
      { type: "open", id: "24" },
      { type: "open", id: -1 },
      { type: "open", id: 1.5 },
      { type: "command", command: "workbench.action.terminal.new" },
      { type: "command", command: "ado.signOut" },
      { type: "eval", code: "x" },
    ])
      expect(isPageMessage(m), JSON.stringify(m)).toBe(false);
  });
});
