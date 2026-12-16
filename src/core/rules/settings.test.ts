import { describe, expect, it, vi } from "vitest";
import { readRulesSettings, readsNeeded, type RulesGetter } from "./settings";

const from =
  (values: Record<string, unknown>): RulesGetter =>
  (k) =>
    values[k];

describe("readRulesSettings", () => {
  it("has every rule off when nothing is set (FR-001)", () => {
    const s = readRulesSettings(from({}));
    expect(s.alwaysShowAlerts).toBe(false);
    expect(s.alertOwner).toBe("shared");
    expect(s.workItems).toMatchObject({
      tasksOpenWhenFinished: false,
      taskBranchNotLinked: false,
      taskPullRequestNotLinked: false,
      noTasksWhenStarted: false,
      duplicates: false,
      notInSprintPlan: false,
      requiredFields: [],
      tagGroups: [],
    });
    expect(s.workItems.pullRequestTask.enabled).toBe(false);
    expect(s.pullRequests).toMatchObject({
      titlePattern: undefined,
      minDescriptionLength: 0,
      minRequiredReviewers: 0,
      requireLinkedWorkItem: false,
      maxOpenDays: 0,
      maxFilesChanged: 0,
      requiredChanges: [],
    });
    for (const k of ["duplicates", "notInSprintPlan", "requiredChanges", "labels"] as const)
      expect(readsNeeded(s, k)).toBe(false);
  });

  it("defaults the PR task pattern and matches it ignoring case", () => {
    const s = readRulesSettings(from({ "pullRequestTask.enabled": true }));
    expect(s.workItems.pullRequestTask.titlePattern?.test("open a pull request")).toBe(true);
  });

  it("reads the list shapes and drops malformed entries", () => {
    const s = readRulesSettings(
      from({
        requiredFields: [
          { types: ["Bug"], states: ["Active"], referenceNames: ["Microsoft.VSTS.TCM.ReproSteps"] },
          { types: ["Bug"], referenceNames: [] },
          "x",
        ],
        tagGroups: [
          { name: "Stretch", tags: ["a", "b"], titleText: " [S] " },
          { name: "", tags: ["c"] },
          { name: "NoTags", tags: [] },
        ],
        "pullRequests.requiredChanges": [
          { name: "Docs", paths: "docs/**", skipLabel: "no-docs" },
          { name: "", paths: "x" },
        ],
      }),
    );
    expect(s.workItems.requiredFields).toEqual([
      { types: ["Bug"], states: ["Active"], referenceNames: ["Microsoft.VSTS.TCM.ReproSteps"] },
    ]);
    expect(s.workItems.tagGroups).toEqual([
      { name: "Stretch", tags: ["a", "b"], titleText: "[S]" },
    ]);
    expect(s.pullRequests.requiredChanges).toEqual([
      { name: "Docs", paths: "docs/**", skipLabel: "no-docs" },
    ]);
    expect(readsNeeded(s, "requiredChanges")).toBe(true);
  });

  it("treats negative, fractional or non numeric limits as off or floors them", () => {
    const s = readRulesSettings(
      from({
        "pullRequests.minDescriptionLength": -3,
        "pullRequests.maxOpenDays": "5",
        "pullRequests.maxFilesChanged": 40.7,
      }),
    );
    expect(s.pullRequests).toMatchObject({
      minDescriptionLength: 0,
      maxOpenDays: 0,
      maxFilesChanged: 40,
    });
  });

  it("turns a rule with an invalid regex off and logs it once", () => {
    const log = vi.fn();
    const get = from({ "pullRequests.titlePattern": "(" });
    expect(readRulesSettings(get, log).pullRequests.titlePattern).toBeUndefined();
    readRulesSettings(get, log);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0]?.[0]).toContain("pullRequests.titlePattern");
  });
});

describe("requiredFields renamed key", () => {
  it("a rule with the old `fields` is off and says so once", () => {
    const log = vi.fn();
    const get = from({ requiredFields: [{ types: ["Bug"], fields: ["Custom.X"] }] });
    expect(readRulesSettings(get, log).workItems.requiredFields).toEqual([]);
    readRulesSettings(get, log);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0]![0]).toContain('"fields", which is now "referenceNames"');
  });
  it("reads alertOwner: only `assignee` changes it, anything else is shared", () => {
    expect(readRulesSettings(from({ alertOwner: "assignee" })).alertOwner).toBe("assignee");
    expect(readRulesSettings(from({ alertOwner: "nobody" })).alertOwner).toBe("shared");
  });
});
