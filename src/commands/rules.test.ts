import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ warn: vi.fn(), error: vi.fn() }));

vi.mock("vscode", () => ({
  window: {
    showWarningMessage: h.warn,
    showErrorMessage: h.error,
    showQuickPick: vi.fn(async (c: unknown[]) => c[0]),
    showInformationMessage: vi.fn(),
  },
  commands: { registerCommand: vi.fn(), executeCommand: vi.fn() },
}));

import { addSkipLabel, fixRule } from "./rules";

const deps = () => ({ addLabel: vi.fn().mockResolvedValue(undefined), refresh: vi.fn() });

beforeEach(() => {
  h.warn.mockReset();
  h.error.mockReset();
});

describe("addSkipLabel (025 US4)", () => {
  it("asks first, saying what it writes, then adds the label and refreshes", async () => {
    h.warn.mockResolvedValue("Add label");
    const d = deps();
    await addSkipLabel(d, "repo1/42", "no-notes");
    expect(h.warn.mock.calls[0]![0]).toBe('Add the label "no-notes" to PR #42?');
    expect(h.warn.mock.calls[0]![1]).toMatchObject({ modal: true });
    expect(d.addLabel).toHaveBeenCalledWith("repo1", 42, "no-notes");
    expect(d.refresh).toHaveBeenCalled();
  });

  it("writes nothing when the user cancels", async () => {
    h.warn.mockResolvedValue(undefined);
    const d = deps();
    await addSkipLabel(d, "repo1/42", "no-notes");
    expect(d.addLabel).not.toHaveBeenCalled();
    expect(d.refresh).not.toHaveBeenCalled();
  });

  it("tells a failure and does not refresh", async () => {
    h.warn.mockResolvedValue("Add label");
    const d = deps();
    d.addLabel.mockRejectedValue(new Error("403"));
    await addSkipLabel(d, "repo1/42", "no-notes");
    expect(h.error.mock.calls[0]![0]).toContain("403");
    expect(d.refresh).not.toHaveBeenCalled();
  });

  it("ignores a key that is not a pull request", async () => {
    const d = deps();
    await addSkipLabel(d, "nonsense", "x");
    expect(h.warn).not.toHaveBeenCalled();
  });
});

describe("fixRule: Fill (029 T008)", () => {
  const base = {
    alertsOf: () => [
      { rule: "requiredFields" as const, message: '"Fix" is empty', fix: { field: "Fix" } },
    ],
    typeOf: () => "Bug",
    linkBranch: vi.fn(),
    linkPullRequest: vi.fn(),
    openItem: vi.fn(),
  };

  it("picking Fill calls fill with the item and the field", async () => {
    const fill = vi.fn().mockResolvedValue(undefined);
    await fixRule({ ...base, canFill: () => true, fill }, 7);
    expect(fill).toHaveBeenCalledWith(7, "Fix");
  });

  it("offers nothing when no fill entry applies", async () => {
    const fill = vi.fn();
    await fixRule({ ...base, canFill: () => false, fill }, 7);
    expect(fill).not.toHaveBeenCalled();
  });
});
