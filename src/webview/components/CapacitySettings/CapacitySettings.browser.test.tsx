import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import type { ProjectCapacity } from "../../../core/planner/people/settings.ts";
import { CapacitySettings, type CapacitySettingsProps } from "./CapacitySettings.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  host = undefined;
});

const value: ProjectCapacity = {
  conversion: { kind: "velocity", sprints: 3 },
  checkPersonActivities: false,
  skillRules: [],
};

function render(props: Partial<CapacitySettingsProps> = {}) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <CapacitySettings
        project="example-project"
        requirementType="User Story"
        taskHoursAvailable
        value={value}
        estimateFields={[{ ref: "Microsoft.VSTS.Scheduling.StoryPoints", name: "Story Points" }]}
        {...props}
      />,
    ),
  );
  return host;
}
const button = (name: string) =>
  [...host!.querySelectorAll("button")].find((b) => b.textContent === name)!;

describe("CapacitySettings", () => {
  it("starts Off with Save disabled and names the level", () => {
    render();
    expect(button("Save").disabled).toBe(true);
    expect(host!.textContent).toContain("User Story estimates");
    expect(host!.textContent).not.toContain("PBI");
  });

  it("saves the ratio conversion", async () => {
    const onSave = vi.fn();
    render({ onSave });
    await userEvent.click(host!.querySelectorAll<HTMLInputElement>("input[type=radio]")[2]!);
    await userEvent.click(host!.querySelectorAll<HTMLInputElement>("input[type=radio]")[4]!);
    expect(host!.textContent).toContain("= 7.5 units");
    expect(button("Save").disabled).toBe(false);
    await userEvent.click(button("Save"));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "pbiEstimates",
        conversion: { kind: "ratio", unitsPerDay: 1, focus: 1, hoursPerDay: 8 },
      }),
    );
  });

  it("disables Task hours and opens the guide by anchor", async () => {
    const onOpenGuide = vi.fn();
    render({ taskHoursAvailable: false, onOpenGuide });
    expect(host!.querySelectorAll<HTMLInputElement>("input[type=radio]")[1]!.disabled).toBe(true);
    await userEvent.click(button("Why is Task hours unavailable?"));
    expect(onOpenGuide).toHaveBeenCalledWith("why-is-task-hours-unavailable");
  });

  it("shows the Microsoft link and the refusal", () => {
    render({ refusal: "Locked.", value: { ...value, mode: "taskHours" } });
    expect(host!.querySelector("a")?.getAttribute("href")).toContain("set-capacity");
    expect(host!.querySelector("[role=alert]")?.textContent).toContain("Locked.");
  });

  it("adds, reorders and removes skill rules and saves them in order", async () => {
    const onSave = vi.fn();
    const onNeedSkillValues = vi.fn();
    render({
      onSave,
      onNeedSkillValues,
      requirementPlural: "User Stories",
      activities: ["Development", "Design"],
      unmatched: 4,
      value: { ...value, mode: "pbiEstimates", skillRules: [{ source: "tag", value: "a" }] },
    });
    expect(host!.textContent).toContain("4 User Stories and Bugs");
    await userEvent.click(button("+ Add rule"));
    const second = host!.querySelector<HTMLInputElement>('input[aria-label="Value of rule 2"]')!;
    expect(button("Save").disabled).toBe(true);
    await userEvent.fill(second, "b");
    await userEvent.selectOptions(
      host!.querySelector('select[aria-label="Activity of rule 2"]')!,
      "Design",
    );
    await userEvent.click(host!.querySelector('button[aria-label="Move rule 2 up"]')!);
    await userEvent.click(button("Pick…"));
    expect(onNeedSkillValues).toHaveBeenCalledWith("tag", undefined);
    await userEvent.keyboard("{Escape}");
    await userEvent.click(host!.querySelector('button[aria-label="Remove rule 2"]')!);
    await userEvent.click(button("Save"));
    expect(onSave.mock.calls[0]![0].skillRules).toEqual([
      { source: "tag", value: "b", activity: "Design" },
    ]);
  });
});
