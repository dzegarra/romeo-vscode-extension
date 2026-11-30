import { describe, expect, it } from "vitest";
import { SHARED_FLAGS, sharedContext, sharedTarget } from "../../webview/testing/menuContract";
import { ACTION_CATALOG, entriesFor } from "./catalog";

// The three views write the same context for the same item (their browser tests), so the same
// entries are offered in each, and in the Details "All actions…" QuickPick (017 SC-001).
describe("the entries of one item are the same in every view", () => {
  it("entriesFor gives the list the menu of the sidebar, Details and timeline shows", () => {
    const entries = entriesFor(sharedTarget(24, "Story"), SHARED_FLAGS);
    expect(entries.map((e) => e.action)).toEqual([
      "openInDetails",
      "openInTimeline",
      "openInAzure",
      "copyIdAndTitle",
      "copyId",
      "copyLink",
      "changeState",
      "assignTo",
      "addTask",
      "linkToPullRequest",
    ]);
    // What the menu of package.json would show for that context (its `when` atoms) is the same.
    const context = sharedContext(24, "Story");
    const shown = ACTION_CATALOG.filter((e) =>
      e.clauses.some((clause) =>
        clause.every(({ key, equals, not }) =>
          equals !== undefined
            ? context[key] === equals
            : not
              ? context[key] !== true
              : context[key] === true,
        ),
      ),
    ).map((e) => e.action);
    expect(new Set(shown)).toEqual(new Set(entries.map((e) => e.action)));
  });
});
