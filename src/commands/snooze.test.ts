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

import { snoozeAlert, snoozesOf } from "./snooze";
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
