import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ update: vi.fn(), info: vi.fn(), pick: vi.fn() }));
vi.mock("vscode", () => ({
  ConfigurationTarget: { Global: 1 },
  workspace: { getConfiguration: () => ({ update: h.update }) },
  QuickPickItemKind: { Separator: -1 },
  window: { showInformationMessage: h.info, showQuickPick: h.pick },
}));

import { hideBranchStatus, pickCiRun, showWhatBroke } from "./ci";
import { ciRunGroups } from "../core/ci/ciTooltip";

describe("ci commands", () => {
  beforeEach(() => vi.clearAllMocks());

  it("hides at the Global target and names the setting", async () => {
    await hideBranchStatus();
    expect(h.update).toHaveBeenCalledWith("ci.showBranchStatus", false, 1);
    expect(h.info.mock.calls[0]?.[0]).toContain("romeo-azdo.ci.showBranchStatus");
  });

  it("opens the first failed run, or says nothing is broken", async () => {
    const open = vi.fn();
    await showWhatBroke({ whatBroke: () => "https://run/1", open });
    expect(open).toHaveBeenCalledWith("https://run/1");
    await showWhatBroke({ whatBroke: () => undefined, open });
    expect(open).toHaveBeenCalledTimes(1);
    expect(h.info).toHaveBeenCalled();
  });

  it("pickCiRun lists the runs and opens the picked one", async () => {
    const groups = ciRunGroups({
      pullRequestRuns: [],
      mergeRuns: [],
      branchRuns: [
        { branch: "exp", run: { id: 1, pipeline: "CI", state: "succeeded", url: "https://r/1" } },
      ],
    });
    const open = vi.fn();
    h.pick.mockImplementationOnce(async (items: { label: string }[]) => items[1]);
    await pickCiRun({ groups: () => groups, open });
    expect(h.pick.mock.calls[0]?.[0][0]).toMatchObject({ kind: -1 });
    expect(open).toHaveBeenCalledWith("https://r/1");
    await pickCiRun({ groups: () => [], open });
    expect(h.info).toHaveBeenCalledWith("No CI runs to show.");
  });
});
