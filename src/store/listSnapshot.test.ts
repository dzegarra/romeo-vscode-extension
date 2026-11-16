import { describe, expect, it } from "vitest";
import { leanItem, snapshotFor } from "./listSnapshot";

describe("listSnapshot (006 T026, FR-017)", () => {
  it("leaves out rich text, by name for System.* and by form for the process's own fields", () => {
    const w = leanItem({
      id: 1,
      rev: 2,
      fields: {
        "System.Title": "Fix <b>bold</b> titles",
        "System.Description": "<div>secret</div>",
        "System.History": "said something",
        "Custom.Steps": "<ol><li>one</li></ol>",
        "Custom.Effort": 3,
        "Custom.Column": "Doing",
        "Custom.Long": "x".repeat(2_001),
      },
    });
    expect(Object.keys(w.fields).sort()).toEqual([
      "Custom.Column",
      "Custom.Effort",
      "System.Title",
    ]);
  });

  it("is used only for the same user and the same sprints", () => {
    const s = { meId: "me", shape: "p\\s1", mine: [1], items: [], expanded: [], unreadable: [] };
    expect(snapshotFor("me", "p\\s1")(s)).toBe(true);
    expect(snapshotFor("other", "p\\s1")(s)).toBe(false);
    expect(snapshotFor("me", "p\\s2")(s)).toBe(false);
    expect(snapshotFor("me", "p\\s1")({ ...s, items: [{ id: "1" }] })).toBe(false);
  });
});
