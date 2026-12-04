import { describe, expect, it } from "vitest";
import { isPageMessage, parseRetryEnded } from "./protocol";

describe("page messages are validated by the host (004 T014)", () => {
  it("accepts the known messages", () => {
    for (const m of [
      { type: "ready" },
      { type: "refresh" },
      { type: "open", id: 24 },
      { type: "openDetails", id: 24 },
      { type: "copyLink", id: 24 },
      { type: "changeState", id: 24 },
      { type: "seen", id: 24 },
      { type: "tab", tab: "now" },
      { type: "tab", tab: "work" },
      { type: "tab", tab: "prs" },
      { type: "command", command: "romeo-azdo.signIn" },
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
      { type: "openDetails" },
      { type: "openDetails", id: "24" },
      { type: "openDetails", id: 0 },
      { type: "openDetails", id: 1.5 },
      { type: "seen", id: 0 },
      { type: "changeState", id: 0 },
      { type: "changeState" },
      { type: "command", command: "workbench.action.terminal.new" },
      { type: "command", command: "romeo-azdo.signOut" },
      { type: "tab" },
      { type: "tab", tab: "details" },
      { type: "tab", tab: 1 },
      { type: "eval", code: "x" },
    ])
      expect(isPageMessage(m), JSON.stringify(m)).toBe(false);
  });
});

describe("the sidebar's messages (010 T008, contracts/view-model.md)", () => {
  const filters = {
    hiddenTypes: ["x"],
    hiddenCategories: ["Proposed"],
    hiddenPrStatuses: ["none"],
  };

  it("accepts each new message with valid fields", () => {
    for (const m of [
      { type: "setSearch", text: "" },
      { type: "setSearch", text: "store cards" },
      { type: "setFilters", filters },
      {
        type: "setFilters",
        filters: {
          hiddenTypes: [],
          hiddenCategories: [],
          hiddenPrStatuses: [],
        },
      },
      {
        type: "setFilters",
        filters: { ...filters, hiddenCategories: ["Unknown", "Removed"] },
      },
      // A set from before 019, with missing keys, still passes: a missing key reads as empty.
      { type: "setFilters", filters: { hiddenTypes: [], hiddenPrStatuses: [] } },
      {
        type: "setFilters",
        filters: {
          ...filters,
          hiddenStates: ["Active"],
          hiddenPriorities: ["1", "none"],
          hiddenWaiting: ["open", "none"],
          hiddenDuplicates: ["duplicates"],
        },
      },
      { type: "retry", source: "reviews" },
      { type: "retry", source: "pullRequests" },
      { type: "retry", source: "branches" },
      { type: "resetFilters", clearSearch: true },
      { type: "resetFilters", clearSearch: false },
      { type: "showOnlyAlerts", on: true },
      { type: "showOnlyAlerts", on: false },
      {
        type: "openPullRequest",
        key: "affcfc60-188a-4dd8-8b10-03927fd354e5/2",
      },
      {
        type: "copyPullRequestLink",
        key: "affcfc60-188a-4dd8-8b10-03927fd354e5/2",
      },
      { type: "openCleanup" },
      { type: "command", command: "romeo-azdo.sidebar.revealWorkItem" },
    ])
      expect(isPageMessage(m), JSON.stringify(m)).toBe(true);
  });

  it("refuses a wrong type, a missing field, an unknown category or a non-string key", () => {
    for (const m of [
      { type: "setSearch" },
      { type: "setSearch", text: 3 },
      { type: "setSearch", text: "x".repeat(201) },
      { type: "setFilters" },
      { type: "setFilters", filters: null },
      { type: "setFilters", filters: { ...filters, hiddenWaiting: ["later"] } },
      { type: "setFilters", filters: { ...filters, hiddenDuplicates: ["other"] } },
      { type: "setFilters", filters: { ...filters, hiddenStates: [1] } },
      { type: "retry" },
      { type: "retry", source: "tasks" },
      { type: "setFilters", filters: { ...filters, hiddenTypes: "x" } },
      { type: "setFilters", filters: { ...filters, hiddenTypes: [1] } },
      {
        type: "setFilters",
        filters: { ...filters, hiddenCategories: ["Doing"] },
      },
      {
        type: "setFilters",
        filters: { ...filters, hiddenCategories: ["proposed"] },
      },
      { type: "resetFilters" },
      { type: "resetFilters", clearSearch: "yes" },
      { type: "showOnlyAlerts" },
      { type: "showOnlyAlerts", on: "yes" },
      { type: "openPullRequest" },
      { type: "openPullRequest", key: 2 },
      { type: "openPullRequest", key: "repo" },
      { type: "openPullRequest", key: "repo/0" },
      { type: "openPullRequest", key: "../x/2" },
      { type: "openPullRequest", key: "a/b/2" },
      { type: "copyPullRequestLink", key: "repo/0" },
    ])
      expect(isPageMessage(m), JSON.stringify(m)).toBe(false);
  });
});

describe("the host's retryEnded message (019 FR-009)", () => {
  it("is read for the three sources and for nothing else", () => {
    for (const source of ["reviews", "pullRequests", "branches"] as const)
      expect(parseRetryEnded({ type: "retryEnded", source })).toBe(source);
    for (const m of [
      undefined,
      null,
      "retryEnded",
      { type: "retryEnded" },
      { type: "retryEnded", source: "tasks" },
      { type: "retryEnded", source: 3 },
      { type: "state", source: "reviews" },
      { source: "reviews" },
    ])
      expect(parseRetryEnded(m), JSON.stringify(m)).toBeUndefined();
  });
});

describe("the PRs tab's messages (020)", () => {
  const key = "70a36a81-5239-4ed0-87ee-3935e3f7221c/55";
  it("accepts setPrOption for the four settings, restartMerge and retarget", () => {
    for (const m of [
      { type: "setPrOption", key: "includeOptional", value: true },
      { type: "setPrOption", key: "reviewedPeriod", value: "active" },
      { type: "setPrOption", key: "completedPeriod", value: "fortnight" },
      { type: "setPrOption", key: "showDrafts", value: false },
      { type: "restartMerge", key },
      { type: "retarget", key },
      { type: "addSkipLabel", prKey: key, label: "no-notes" },
    ])
      expect(isPageMessage(m), JSON.stringify(m)).toBe(true);
  });

  it("refuses another key, a wrong value or a bad PR key", () => {
    for (const m of [
      { type: "setPrOption", key: "organization", value: "x" },
      { type: "setPrOption", key: "overdueAfterDays", value: 0 },
      { type: "setPrOption", key: "includeOptional", value: "true" },
      { type: "setPrOption", key: "completedPeriod", value: "active" },
      { type: "setPrOption", value: true },
      { type: "restartMerge" },
      { type: "restartMerge", key: "55" },
      { type: "retarget", key: "a/b" },
      { type: "addSkipLabel", prKey: key, label: " " },
      { type: "addSkipLabel", prKey: "55", label: "x" },
    ])
      expect(isPageMessage(m), JSON.stringify(m)).toBe(false);
  });
});
