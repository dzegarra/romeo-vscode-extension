import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ update: vi.fn(), info: vi.fn() }));
vi.mock("vscode", () => ({
  ConfigurationTarget: { Global: 1 },
  workspace: { getConfiguration: () => ({ update: h.update }) },
  window: { showInformationMessage: h.info },
}));

import { hideBranchStatus, showWhatBroke } from "./ci";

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
});
