import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ pick: vi.fn(), input: vi.fn(), info: vi.fn() }));

vi.mock("vscode", () => ({
  window: {
    showQuickPick: h.pick,
    showInputBox: h.input,
    showInformationMessage: h.info,
  },
  commands: { registerCommand: vi.fn() },
}));

import { showSnoozed, snoozeAlert, snoozesOf, snoozeWarning, unsnoozeAlerts } from "./snooze";
import type { Snooze } from "../core/rules/snooze";
import type { Alert } from "../core/rules/alerts";

const A: Alert = { rule: "noTasksWhenStarted", message: "A has no tasks" };
const B: Alert = { rule: "pullRequestTask", message: "PR 7 has no PR task", subject: "7" };
const NOW = new Date(2026, 11, 16, 10, 0).getTime(); // Wednesday
const deps = (alerts: Alert[]) => ({
  alertsOf: () => alerts,
  project: () => "P",
  workingDays: () => ["monday", "tuesday", "wednesday", "thursday", "friday"],
  add: vi.fn(),
  now: () => NOW,
  locale: "en-GB",
});

beforeEach(() => {
  h.pick.mockReset();
  h.input.mockReset();
  h.info.mockReset();
});

describe("snoozeAlert (054 US1)", () => {
  it("lists the alerts, then All N alerts, then the durations with their end", async () => {
    h.pick.mockImplementation(async (c: { label: string }[]) => c[0]);
    await snoozeAlert(deps([A, B]), 5);
    const first = h.pick.mock.calls[0]![0] as { label: string }[];
    expect(first.map((c) => c.label)).toEqual([
      "A has no tasks",
      "PR 7 has no PR task",
      "All 2 alerts",
    ]);
    const second = h.pick.mock.calls[1]![0] as { label: string; description?: string }[];
    expect(second.map((c) => c.label)).toEqual([
      "1 hour",
      "4 hours",
      "Until tomorrow",
      "Until next week",
      "Custom…",
    ]);
    expect(second[0]!.description).toBe("until 11:00");
  });

  it("snoozes the picked alert for the picked duration", async () => {
    const d = deps([A, B]);
    h.pick.mockImplementation(async (c: { label: string }[]) =>
      c.some((x) => x.label === "1 hour") ? c[0] : c[1],
    );
    await snoozeAlert(d, 5);
    expect(d.add).toHaveBeenCalledWith({
      project: "P",
      kind: "wi",
      id: 5,
      rule: "pullRequestTask",
      subject: "7",
      end: NOW + 3_600_000,
    });
  });

  it("All N alerts snoozes every alert", async () => {
    const d = deps([A, B]);
    h.pick.mockImplementation(async (c: { label: string }[]) =>
      c.at(-1)!.label === "All 2 alerts" ? c.at(-1) : c[1],
    );
    await snoozeAlert(d, 5);
    expect(d.add.mock.calls[0]).toHaveLength(2);
  });

  it("Custom… asks in an input box and validates it", async () => {
    const d = deps([A]);
    h.pick.mockImplementation(
      async (c: { label: string }[]) => c.find((x) => x.label === "Custom…") ?? c[0],
    );
    h.input.mockResolvedValue("2h");
    await snoozeAlert(d, 5);
    const opts = h.input.mock.calls[0]![0] as { validateInput: (t: string) => string | undefined };
    expect(opts.validateInput("0h")).toBeDefined();
    expect(opts.validateInput("31d")).toBeDefined();
    expect(opts.validateInput("abc")).toBeDefined();
    expect(opts.validateInput("2h")).toBeUndefined();
    expect(d.add).toHaveBeenCalledWith(expect.objectContaining({ end: NOW + 2 * 3_600_000 }));
  });

  it("changes nothing when cancelled, and says so when there is nothing to snooze", async () => {
    const d = deps([A]);
    h.pick.mockResolvedValue(undefined);
    await snoozeAlert(d, 5);
    expect(d.add).not.toHaveBeenCalled();
    await snoozeAlert(deps([]), 5);
    expect(h.info).toHaveBeenCalled();
  });
});

describe("snoozesOf", () => {
  it("keeps the subject only when the alert has one", () => {
    expect(snoozesOf("P", 1, [A, B], 9)).toEqual([
      { project: "P", kind: "wi", id: 1, rule: "noTasksWhenStarted", end: 9 },
      { project: "P", kind: "wi", id: 1, rule: "pullRequestTask", subject: "7", end: 9 },
    ]);
  });
});

describe("snoozeWarning (054 US2)", () => {
  it("lists the PR's lines and snoozes the picked one under the PR's id", async () => {
    const d = {
      ...deps([]),
      prLinesOf: () => [
        { rule: "minRequiredReviewers" as const, text: "Add 1 more required reviewer" },
        { rule: "requiredChanges" as const, subject: "Notes", text: "No notes change" },
      ],
    };
    h.pick.mockImplementation(async (c: { label: string }[]) =>
      c.some((x) => x.label === "1 hour") ? c[0] : c[1],
    );
    await snoozeWarning(d, "repo/51", 51);
    const first = h.pick.mock.calls[0]![0] as { label: string }[];
    expect(first.map((c) => c.label)).toEqual([
      "Add 1 more required reviewer",
      "No notes change",
      "All 2 warnings",
    ]);
    expect(d.add).toHaveBeenCalledWith({
      project: "P",
      kind: "pr",
      id: 51,
      rule: "requiredChanges",
      subject: "Notes",
      end: NOW + 3_600_000,
    });
  });

  it("says so when the PR has nothing to snooze", async () => {
    const d = deps([]);
    await snoozeWarning(d, "repo/51", 51);
    expect(h.info).toHaveBeenCalledWith("PR 51 has no team rule warning to snooze.");
    expect(d.add).not.toHaveBeenCalled();
  });
});

describe("unsnoozeAlerts and showSnoozed (054 US3)", () => {
  const s = (patch: Partial<Snooze>): Snooze => ({
    project: "P",
    kind: "wi",
    id: 5,
    rule: "noTasksWhenStarted",
    end: NOW + 3_600_000,
    ...patch,
  });
  const store = (list: Snooze[]) => {
    let live = list;
    return {
      ...deps([]),
      list: () => live,
      remove: vi.fn((match: (x: Snooze) => boolean) => {
        live = live.filter((x) => !match(x));
      }),
      messageOf: (x: Snooze) => (x.rule === "noTasksWhenStarted" ? "A has no tasks" : undefined),
      live: () => live,
    };
  };

  it("ends the only snooze of an item without a pick", async () => {
    const d = store([s({}), s({ id: 6 })]);
    await unsnoozeAlerts(d, "wi", 5);
    expect(h.pick).not.toHaveBeenCalled();
    expect(d.live()).toEqual([s({ id: 6 })]);
  });

  it("offers All N first, then each snooze, when there are several", async () => {
    const d = store([s({}), s({ rule: "pullRequestTask", subject: "7", end: NOW + 7_200_000 })]);
    h.pick.mockImplementation(async (c: { label: string }[]) => c[2]);
    await unsnoozeAlerts(d, "wi", 5);
    const choices = h.pick.mock.calls[0]![0] as { label: string; description?: string }[];
    expect(choices.map((c) => c.label)).toEqual([
      "All 2 snoozed alerts",
      "A has no tasks",
      "pullRequestTask (7)",
    ]);
    expect(choices[1]!.description).toBe("until 11:00");
    expect(d.live()).toEqual([s({})]);
  });

  it("does not touch another project's or another kind's snoozes", async () => {
    const d = store([s({ project: "Q" }), s({ kind: "pr" })]);
    await unsnoozeAlerts(d, "wi", 5);
    expect(h.info).toHaveBeenCalled();
    expect(d.remove).not.toHaveBeenCalled();
  });

  it("Show snoozed alerts lists the project's, soonest first; picking one ends it", async () => {
    const late = s({ id: 9, kind: "pr", rule: "titlePattern", end: NOW + 9_000_000 });
    const d = store([late, s({}), s({ project: "Q" })]);
    h.pick.mockImplementation(async (c: unknown[]) => c[1]);
    await showSnoozed(d);
    const choices = h.pick.mock.calls[0]![0] as { label: string }[];
    expect(choices.map((c) => c.label)).toEqual(["#5 A has no tasks", "PR 9 titlePattern"]);
    expect(d.live()).toEqual([s({}), s({ project: "Q" })]);
  });

  it("says No snoozed alerts when there is none", async () => {
    await showSnoozed(store([s({ project: "Q" })]));
    expect(h.info).toHaveBeenCalledWith("No snoozed alerts");
    expect(h.pick).not.toHaveBeenCalled();
  });
});
