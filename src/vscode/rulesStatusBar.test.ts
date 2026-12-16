import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const item = {
    text: "",
    tooltip: undefined as unknown,
    command: undefined as unknown,
    name: "",
    backgroundColor: undefined as unknown,
    show: vi.fn(),
    hide: vi.fn(),
    dispose: vi.fn(),
  };
  return { item, create: vi.fn() };
});

vi.mock("vscode", () => ({
  commands: { registerCommand: vi.fn() },
  StatusBarAlignment: { Left: 1, Right: 2 },
  ThemeColor: class {
    constructor(public id: string) {}
  },
  MarkdownString: class {
    constructor(public value: string) {}
  },
  window: {
    createStatusBarItem: (...a: unknown[]) => {
      h.create(...a);
      return h.item;
    },
  },
}));

import { STATUS_BAR_PRIORITY } from "../core/statusBar/order";
import { RulesStatusBar } from "./rulesStatusBar";
import { SHOW_WORK_TO_FIX } from "../commands/sidebar";

const items = [
  { id: 1, title: "A *b*", alerts: [{ message: "x" }] },
  { id: 2, title: "B", alerts: [] },
  { id: 3, title: "C", alerts: [{ message: "y" }, { message: "z" }] },
];

describe("RulesStatusBar", () => {
  beforeEach(() => {
    h.item.show.mockClear();
    h.item.hide.mockClear();
  });

  it("sits at its priority and runs the show command on click", () => {
    const bar = new RulesStatusBar({ set: vi.fn() });
    expect(h.create.mock.calls.at(-1)?.[2]).toBe(STATUS_BAR_PRIORITY.rulesToFix);
    expect(h.item.command).toMatchObject({ command: SHOW_WORK_TO_FIX });
    bar.dispose();
  });

  it("shows N to fix and adds one to the badge per item with alerts", () => {
    const set = vi.fn();
    const bar = new RulesStatusBar({ set });
    bar.update(items);
    expect(h.item.text).toBe("$(warning) 2 to fix");
    expect(h.item.show).toHaveBeenCalled();
    expect(set).toHaveBeenLastCalledWith("rules", 2, ["2 work items to fix"]);
    expect((h.item.tooltip as { value: string }).value).toContain("- 1 A \\*b\\*: x");
  });

  it("is hidden at 0 and takes its count off the badge", () => {
    const set = vi.fn();
    const bar = new RulesStatusBar({ set });
    bar.update([]);
    expect(h.item.hide).toHaveBeenCalled();
    expect(h.item.show).not.toHaveBeenCalled();
    expect(set).toHaveBeenLastCalledWith("rules", 0, []);
  });

  it("054: the tooltip adds M snoozed; snoozes alone show nothing", () => {
    const set = vi.fn();
    const bar = new RulesStatusBar({ set });
    bar.update(items, 3);
    expect((h.item.tooltip as { value: string }).value).toContain("_3 snoozed_");
    h.item.show.mockClear();
    bar.update([], 3);
    expect(h.item.hide).toHaveBeenCalled();
    expect(h.item.show).not.toHaveBeenCalled();
    expect(set).toHaveBeenLastCalledWith("rules", 0, []);
  });
});
