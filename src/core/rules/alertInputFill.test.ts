import { describe, expect, it } from "vitest";
import type { WorkItemCard } from "../myWork/model";
import type { FillEntry } from "../fill/settings";
import { alertsOfCard, fillClearOn, type AlertContext } from "./alertInput";

// 029 US3: the Clear alert is built from the sidebar's items (FR-009), with the rules all off.

const entry = (o: Partial<FillEntry> = {}): FillEntry => ({
  referenceName: "Custom.Fix",
  types: ["Bug"],
  states: ["Resolved"],
  source: { kind: "command", command: "x" },
  suffix: "",
  clearWhenReopened: true,
  ...o,
});
const OFF = {
  tasksOpenWhenFinished: false,
  taskBranchNotLinked: false,
  taskPullRequestNotLinked: false,
  pullRequestTask: { enabled: false, titlePattern: undefined },
  noTasksWhenStarted: false,
  duplicates: false,
  notInSprintPlan: false,
  requiredFields: [],
  tagGroups: [],
};
const card = (state: string, fields: Record<string, unknown>): WorkItemCard =>
  ({
    id: 7,
    type: "Bug",
    title: "t",
    state,
    category: state === "Resolved" ? "Resolved" : "InProgress",
    level: "other",
    tags: [],
    rows: [],
    pullRequestRefs: [],
    fields,
  }) as unknown as WorkItemCard;
const ctx = (entries: FillEntry[], typeFields = true): AlertContext => ({
  settings: {
    workItems: OFF,
    pullRequests: {} as never,
    alwaysShowAlerts: false,
    alertOwner: "shared",
  },
  process: { bugTypes: ["Bug"], types: [] },
  pullRequests: { linked: { status: "unknown" } } as never,
  fill: {
    entries,
    typeFieldsOf: () =>
      typeFields ? [{ referenceName: "Custom.Fix", label: "Fixed in" }] : undefined,
    positionOf: (_t, s) => (s === "Resolved" ? 2 : s === "Active" ? 1 : undefined),
  },
});

describe("Clear alert of a card", () => {
  it("fires on a reopened item holding a value, with every other rule off", () => {
    const alerts = alertsOfCard(card("Active", { "Custom.Fix": "1.2+" }), ctx([entry()]));
    expect(alerts.map((a) => a.rule)).toEqual(["fillReopened"]);
    expect(alerts[0]!.message).toContain('"Fixed in" is still 1.2+');
  });
  it("says nothing: same category, empty field, opt-out, unread fields, other type", () => {
    expect(alertsOfCard(card("Resolved", { "Custom.Fix": "1" }), ctx([entry()]))).toEqual([]);
    expect(alertsOfCard(card("Active", {}), ctx([entry()]))).toEqual([]);
    expect(
      alertsOfCard(
        card("Active", { "Custom.Fix": "1" }),
        ctx([entry({ clearWhenReopened: false })]),
      ),
    ).toEqual([]);
    expect(alertsOfCard(card("Active", { "Custom.Fix": "1" }), ctx([entry()], false))).toEqual([]);
    expect(
      alertsOfCard(card("Active", { "Custom.Fix": "1" }), ctx([entry({ types: ["Story"] })])),
    ).toEqual([]);
  });
  it("fillClearOn is true only with a clearWhenReopened entry", () => {
    expect(fillClearOn([entry()])).toBe(true);
    expect(fillClearOn([entry({ clearWhenReopened: false })])).toBe(false);
    expect(fillClearOn(undefined)).toBe(false);
  });
});
