import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  warn: vi.fn(),
  input: vi.fn(),
  pick: vi.fn(),
  status: vi.fn(),
  info: vi.fn(),
  read: vi.fn(),
}));

vi.mock("vscode", () => ({
  ProgressLocation: { Window: 10 },
  window: {
    showInputBox: h.input,
    showQuickPick: h.pick,
    setStatusBarMessage: h.status,
    showInformationMessage: h.info,
    showWarningMessage: h.warn,
    withProgress: async (_o: unknown, task: () => Promise<unknown>) => task(),
  },
}));
vi.mock("../vscode/fillSources", () => ({ readSource: h.read }));

import type { BatchItem } from "../azdo/batch";
import type { FillEntry } from "../core/fill/settings";
import {
  clearFix,
  fillFix,
  fillWorkItem,
  offerAfterMove,
  openFillBox,
  type FillDeps,
} from "./fill";

const entry = (referenceName: string): FillEntry => ({
  referenceName,
  types: [],
  states: [],
  source: { kind: "command", command: "x" },
  suffix: "",
  clearWhenReopened: false,
});
const item = (fields: Record<string, unknown> = {}): BatchItem =>
  ({
    id: 7,
    rev: 3,
    url: "u",
    fields: { "System.WorkItemType": "Bug", "System.State": "Done", ...fields },
  }) as BatchItem;

const make = (entries: FillEntry[], over: Partial<FillDeps> = {}) => {
  const error = vi.fn();
  const applied = vi.fn();
  const deps: FillDeps = {
    write: { read: vi.fn().mockResolvedValue(item()), applied, error },
    entries: () => entries,
    typeFields: async () => [
      { referenceName: "Custom.Fix", label: "Fix" },
      { referenceName: "Custom.Other", label: "Other" },
    ],
    context: async () => ({ gateway: {} as never, org: "o", project: "p" }),
    writeField: vi.fn().mockResolvedValue({ ok: true, item: item({ "Custom.Fix": "1.0" }) }),
    ...over,
  };
  return { deps, error, applied };
};

beforeEach(() => {
  vi.clearAllMocks();
  h.read.mockResolvedValue({ value: "1.0", note: "From x" });
});

describe("fillWorkItem", () => {
  it("one entry opens the box at once, writes with the revision and refreshes", async () => {
    h.input.mockResolvedValue(" 1.0 ");
    const { deps, applied } = make([entry("Custom.Fix")]);
    await fillWorkItem(deps, 7);
    expect(h.pick).not.toHaveBeenCalled();
    const opts = h.input.mock.calls[0]![0] as Record<string, unknown>;
    expect(opts.title).toBe('"Fix" of #7');
    expect(opts.value).toBe("1.0");
    expect(opts.prompt).toBe("From x");
    expect(opts.valueSelection).toEqual([0, 3]);
    expect((opts.validateInput as (v: string) => unknown)("  ")).toBeDefined();
    expect(deps.writeField).toHaveBeenCalledWith(expect.anything(), "Custom.Fix", "1.0");
    expect(applied).toHaveBeenCalled();
    expect(h.status).toHaveBeenCalledWith(expect.stringContaining("Fix"), 5000);
  });

  it("several entries ask which; closing the pick writes nothing", async () => {
    h.pick.mockResolvedValue(undefined);
    const { deps } = make([entry("Custom.Fix"), entry("Custom.Other")]);
    await fillWorkItem(deps, 7);
    const labels = (h.pick.mock.calls[0]![0] as { label: string }[]).map((p) => p.label);
    expect(labels).toEqual(["Fill Fix", "Fill Other"]);
    expect(h.input).not.toHaveBeenCalled();
  });

  it("no entry applies or the field has a value: nothing is read or written", async () => {
    const { deps } = make([entry("Custom.Fix")], {
      write: {
        read: vi.fn().mockResolvedValue(item({ "Custom.Fix": "x" })),
        applied: vi.fn(),
        error: vi.fn(),
      },
    });
    await fillWorkItem(deps, 7);
    expect(h.read).not.toHaveBeenCalled();
    expect(deps.writeField).not.toHaveBeenCalled();
  });

  it("unread type fields: nothing is offered", async () => {
    const { deps } = make([entry("Custom.Fix")], { typeFields: async () => undefined });
    await fillWorkItem(deps, 7);
    expect(h.input).not.toHaveBeenCalled();
  });
});

describe("openFillBox", () => {
  const applied = { entry: entry("Custom.Fix"), referenceName: "Custom.Fix", label: "Fix" };

  it("a source without a value opens an empty box with the reason", async () => {
    h.read.mockResolvedValue({ note: "No successful run" });
    h.input.mockResolvedValue(undefined);
    const { deps } = make([entry("Custom.Fix")]);
    expect(await openFillBox(deps, item(), applied)).toBe("cancelled");
    const opts = h.input.mock.calls[0]![0] as Record<string, unknown>;
    expect(opts.value).toBe("");
    expect(opts.prompt).toBe("No successful run");
    expect(deps.writeField).not.toHaveBeenCalled();
  });

  it("a conflict says to try again and reads the item again", async () => {
    h.input.mockResolvedValue("1.0");
    const {
      deps,
      error,
      applied: adopt,
    } = make([entry("Custom.Fix")], {
      writeField: vi.fn().mockResolvedValue({ ok: false, error: { kind: "conflict" } }),
    });
    expect(await openFillBox(deps, item(), applied)).toBe("failed");
    expect(error).toHaveBeenCalledWith(expect.stringContaining("Try again"));
    expect(deps.write.read).toHaveBeenCalled();
    expect(adopt).toHaveBeenCalled();
    expect(h.status).not.toHaveBeenCalled();
  });

  it("a refusal shows Azure DevOps' message", async () => {
    h.input.mockResolvedValue("1.0");
    const { deps, error } = make([entry("Custom.Fix")], {
      writeField: vi
        .fn()
        .mockResolvedValue({ ok: false, error: { kind: "refused", message: "TF401320 bad" } }),
    });
    await openFillBox(deps, item(), applied);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("TF401320 bad"));
  });
});

describe("offerAfterMove (029 US2)", () => {
  const before = { type: "Bug", state: "Active" };

  it("opens the box on the returned item when the field is empty", async () => {
    h.input.mockResolvedValue("1.0");
    h.read.mockResolvedValue({ value: "1.0" });
    const { deps } = make([entry("Custom.Fix")]);
    await offerAfterMove(deps, before, item());
    expect(h.input).toHaveBeenCalled();
    expect(deps.writeField).toHaveBeenCalledWith(
      expect.objectContaining({ rev: 3 }),
      "Custom.Fix",
      "1.0",
    );
  });

  it("no box when the field has a value or the state did not change", async () => {
    const { deps } = make([entry("Custom.Fix")]);
    await offerAfterMove(deps, before, item({ "Custom.Fix": "x" }));
    await offerAfterMove(deps, { type: "Bug", state: "Done" }, item());
    expect(h.input).not.toHaveBeenCalled();
  });
});

describe("fillFix (029 T008)", () => {
  it("opens the box for the entry of that field", async () => {
    h.input.mockResolvedValue("2.0");
    h.read.mockResolvedValue({ value: "2.0" });
    const { deps } = make([entry("Custom.Fix"), entry("Custom.Other")]);
    await fillFix(deps, 7, "Custom.Fix");
    expect(deps.writeField).toHaveBeenCalledWith(expect.anything(), "Custom.Fix", "2.0");
  });
});

describe("Clear (029 US3)", () => {
  const clearing = (): FillEntry => ({
    ...entry("Custom.Fix"),
    states: ["Done"],
    clearWhenReopened: true,
  });
  const filled = () => item({ "Custom.Fix": "0.24.63+", "System.State": "Active" });

  it("the fix confirms with the value, then removes the field with the revision", async () => {
    h.warn.mockResolvedValue("Clear");
    const { deps, applied } = make([clearing()], {
      write: { read: vi.fn().mockResolvedValue(filled()), applied: vi.fn(), error: vi.fn() },
    });
    await clearFix(deps, 7, "Custom.Fix");
    const [message, options, button] = h.warn.mock.calls[0]!;
    expect(message).toContain("Fix");
    expect(options.modal).toBe(true);
    expect(options.detail).toContain("0.24.63+");
    expect(button).toBe("Clear");
    expect(deps.writeField).toHaveBeenCalledWith(
      expect.objectContaining({ rev: 3 }),
      "Custom.Fix",
      undefined,
    );
    expect(deps.write.applied).toHaveBeenCalled();
    expect(applied).not.toHaveBeenCalled();
  });

  it("dismissing the confirmation writes nothing", async () => {
    h.warn.mockResolvedValue(undefined);
    const { deps } = make([clearing()], {
      write: { read: vi.fn().mockResolvedValue(filled()), applied: vi.fn(), error: vi.fn() },
    });
    await clearFix(deps, 7, "Custom.Fix");
    expect(deps.writeField).not.toHaveBeenCalled();
  });

  it("an entry without clearWhenReopened, or an empty field: nothing to clear, no question", async () => {
    const { deps } = make([{ ...clearing(), clearWhenReopened: false }], {
      write: { read: vi.fn().mockResolvedValue(filled()), applied: vi.fn(), error: vi.fn() },
    });
    await clearFix(deps, 7, "Custom.Fix");
    expect(h.warn).not.toHaveBeenCalled();
  });

  it("a conflict says to try again", async () => {
    h.warn.mockResolvedValue("Clear");
    const error = vi.fn();
    const { deps } = make([clearing()], {
      write: { read: vi.fn().mockResolvedValue(filled()), applied: vi.fn(), error },
      writeField: vi.fn().mockResolvedValue({ ok: false, error: { kind: "conflict" } }),
    });
    await clearFix(deps, 7, "Custom.Fix");
    expect(error).toHaveBeenCalledWith(expect.stringContaining("Try again"));
  });

  it("after a move back the same confirmation is offered; forward or same state: none", async () => {
    h.warn.mockResolvedValue("Clear");
    const positionOf = (_t: string, s: string) => (s === "Done" ? 2 : 1);
    const { deps } = make([clearing()], { positionOf });
    await offerAfterMove(deps, { type: "Bug", state: "Done" }, filled());
    expect(h.warn).toHaveBeenCalledTimes(1);
    expect(deps.writeField).toHaveBeenCalledWith(expect.anything(), "Custom.Fix", undefined);

    h.warn.mockClear();
    const forward = make([clearing()], { positionOf: () => 3 });
    await offerAfterMove(forward.deps, { type: "Bug", state: "Active" }, filled());
    const same = make([clearing()], { positionOf: () => 2 });
    await offerAfterMove(same.deps, { type: "Bug", state: "Active" }, filled());
    expect(h.warn).not.toHaveBeenCalled();
  });
});
