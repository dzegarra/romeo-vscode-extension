import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseDay, type Day } from "../core/planner/dates";
import { pickPlannerRelease } from "./plannerPanelHost";

const h = vi.hoisted(() => ({
  user: undefined as unknown,
  workspace: undefined as unknown,
  typed: undefined as string | undefined,
  picked: "",
  items: [] as { label: string; description?: string }[],
  updates: [] as [string, unknown, number][],
}));

vi.mock("vscode", () => ({
  ConfigurationTarget: { Global: 1, Workspace: 2 },
  ViewColumn: { Active: -1 },
  window: {
    showQuickPick: async (items: { label: string }[]) => {
      h.items = items;
      return items.find((i) => i.label === h.picked);
    },
    showInputBox: async () => h.typed,
  },
  workspace: {
    getConfiguration: () => ({
      get: () => ({ ...(h.user as object), ...(h.workspace as object) }),
      inspect: () => ({ globalValue: h.user, workspaceValue: h.workspace }),
      update: async (name: string, value: unknown, target: number) => {
        h.updates.push([name, value, target]);
      },
    }),
  },
}));

const d = (iso: string): Day => parseDay(iso) as Day;
const release = { kind: "node", path: "P\\R1" } as const;
const range = { start: d("2027-01-04"), end: d("2027-03-28") };
const SETTING = "planner.workEndsBy";

describe("Work must end by… in the release menu (043/FR-010)", () => {
  beforeEach(() => {
    h.user = undefined;
    h.workspace = undefined;
    h.typed = undefined;
    h.picked = "Work must end by…";
    h.updates = [];
  });

  const pick = () => pickPlannerRelease([], release, range);

  it("is offered only with a release on screen, and shows the date held", async () => {
    h.picked = "";
    await pickPlannerRelease([]);
    expect(h.items.map((i) => i.label)).toEqual(["Date range…"]);
    h.user = { "P\\R1": "2027-02-01" };
    await pick();
    expect(h.items.at(-1)).toEqual({ label: "Work must end by…", description: "2027-02-01" });
  });

  it("saves in the user settings, and picks no release", async () => {
    h.typed = "2027-02-01";
    expect(await pick()).toBeUndefined();
    expect(h.updates).toEqual([[SETTING, { "P\\R1": "2027-02-01" }, 1]]);
  });

  it("saves in the workspace settings when they hold it, without the user's entries", async () => {
    h.user = { other: "2027-05-01" };
    h.workspace = {};
    h.typed = "2027-02-01";
    await pick();
    expect(h.updates).toEqual([[SETTING, { "P\\R1": "2027-02-01" }, 2]]);
  });

  it("clears with an empty text, in both scopes when both have it", async () => {
    h.user = { "P\\R1": "2027-02-01" };
    h.workspace = { "P\\R1": "2027-03-01" };
    h.typed = "";
    await pick();
    expect(h.updates).toEqual([
      [SETTING, {}, 2],
      [SETTING, {}, 1],
    ]);
  });

  it("changes nothing when dismissed", async () => {
    await pick();
    expect(h.updates).toEqual([]);
  });
});
