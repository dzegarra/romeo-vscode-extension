import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tailwind.css";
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
  activityRules: [],
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const FIELDS = [
  { ref: "Microsoft.VSTS.Scheduling.StoryPoints", name: "Story Points", role: true },
  { ref: "Custom.Size", name: "Size" },
];

/** The settings open under a trigger, mounted inside the host (as the pickers' tests do). */
function Open(props: Partial<CapacitySettingsProps>) {
  const anchor = useRef<HTMLButtonElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  return (
    <div ref={frame}>
      <button ref={anchor}>Trigger</button>
      <CapacitySettings
        project="example-project"
        requirementType="User Story"
        taskHoursAvailable
        value={value}
        estimateFields={FIELDS}
        {...props}
        anchor={anchor}
        container={frame}
      />
    </div>
  );
}

async function render(props: Partial<CapacitySettingsProps> = {}) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<Open {...props} />));
  await wait(150);
  return host;
}

const button = (name: string) =>
  [...host!.querySelectorAll("button")].find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent) === name,
  )!;

describe("CapacitySettings", () => {
  it("starts Off with Save disabled and names the level", async () => {
    await render();
    await wait(200);
    expect(button("Save").disabled).toBe(true);
    expect(host!.textContent).toContain("User Story estimates");
    expect(host!.textContent).not.toContain("PBI");
  });

  it("opens with the focus on the chosen mode and the form at its top", async () => {
    await render({ value: { ...value, mode: "pbiEstimates" } });
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        host!.querySelector('[role="radio"][aria-checked="true"]'),
      ),
    );
    const body = [...document.querySelectorAll<HTMLElement>("[role=dialog] div")].find(
      (d) => getComputedStyle(d).overflowY === "auto",
    )!;
    expect(body.scrollTop).toBe(0);
  });

  it("saves the ratio conversion", async () => {
    const onSave = vi.fn();
    await render({ onSave });
    await userEvent.click(host!.querySelectorAll<HTMLElement>("[role=radio]")[2]!);
    await userEvent.click(host!.querySelectorAll<HTMLElement>("[role=radio]")[6]!);
    expect(host!.textContent).toContain("= 7.5 pts");
    expect(host!.textContent).not.toMatch(/ideal|focus/i);
    expect(button("Save").disabled).toBe(false);
    await userEvent.click(button("Save"));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "pbiEstimates",
        conversion: { kind: "ratio", unitsPerDay: 1, focus: 1, hoursPerDay: 8 },
      }),
    );
  });

  it("types the share as a percent, accepts decimals and gives the reason when invalid", async () => {
    const onSave = vi.fn();
    await render({
      onSave,
      value: {
        mode: "pbiEstimates",
        conversion: { kind: "ratio", unitsPerDay: 1, focus: 0.7, hoursPerDay: 8 },
        activityRules: [],
      },
    });
    const share = host!.querySelector<HTMLInputElement>('input[aria-label^="Share of the day"]')!;
    expect(share.value).toBe("70");
    expect(host!.textContent).toContain("someone available 6 h a day in a 10-day sprint:");
    expect(host!.textContent).toContain("60 h ÷ 8 h = 7.5 days × 1 pts × 70 % = 5.3 pts");
    await userEvent.fill(share, "120");
    expect(host!.textContent).toContain("The share of the day goes from 1 to 100 %.");
    expect(button("Save").disabled).toBe(true);
    await userEvent.fill(share, "72.5");
    expect(button("Save").disabled).toBe(false);
    await userEvent.fill(host!.querySelector('input[aria-label="Hours in a working day"]')!, "0");
    expect(host!.textContent).toContain("Hours in a working day must be above 0.");
    await userEvent.fill(host!.querySelector('input[aria-label="Hours in a working day"]')!, "7.5");
    await userEvent.fill(
      host!.querySelector('input[aria-label="Units per full day of work"]')!,
      "",
    );
    expect(host!.textContent).toContain("Type the units for a full day of work.");
    await userEvent.fill(
      host!.querySelector('input[aria-label="Units per full day of work"]')!,
      "2",
    );
    await userEvent.click(button("Save"));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        conversion: { kind: "ratio", unitsPerDay: 2, focus: 0.725, hoursPerDay: 7.5 },
      }),
    );
  });

  it("saves the time unit, a typed target and names; placeholders follow the unit and the field", async () => {
    const onSave = vi.fn();
    await render({ onSave, value: { ...value, mode: "pbiEstimates" } });
    const target = host!.querySelector<HTMLInputElement>('input[placeholder="8"]')!;
    const plural = host!.querySelector<HTMLInputElement>('input[placeholder="points"]')!;
    expect(host!.querySelector('input[placeholder="pts"]')).not.toBeNull();
    expect(host!.textContent).toContain("Empty: 8 h.");
    await userEvent.click(
      [...host!.querySelectorAll("label")].find((l) => l.textContent === "Days")!,
    );
    expect(target.placeholder).toBe("1");
    expect(host!.textContent).toContain("Empty: 1 d.");
    await userEvent.fill(target, "0.8");
    await userEvent.click(
      [...host!.querySelectorAll("label")].find((l) => l.textContent === "Hours")!,
    );
    expect(target.value).toBe("0.8");
    await userEvent.click(
      [...host!.querySelectorAll("label")].find((l) => l.textContent === "Days")!,
    );
    await userEvent.fill(plural, "story points");
    await userEvent.fill(host!.querySelector('input[placeholder="pts"]')!, "SP");
    expect(host!.textContent).toContain("5 SP");
    await userEvent.click(button("Save"));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        timeUnit: "days",
        dailyTarget: 0.8,
        estimateUnit: { plural: "story points", short: "SP" },
      }),
    );
  });

  it("in days the Fixed ratio has no hours in a working day; a bad target blocks Save", async () => {
    await render({
      value: {
        mode: "pbiEstimates",
        timeUnit: "days",
        conversion: { kind: "ratio", unitsPerDay: 1, focus: 0.7, hoursPerDay: 0 },
        activityRules: [],
      },
    });
    expect(host!.querySelector('input[aria-label="Hours in a working day"]')).toBeNull();
    expect(host!.textContent).toContain("someone available 0.75 d a day in a 10-day sprint:");
    expect(host!.textContent).toContain("7.5 d × 1 pts × 70 % = 5.3 pts");
    expect(host!.textContent).not.toMatch(/must be above 0/);
    const target = host!.querySelector<HTMLInputElement>('input[placeholder="1"]')!;
    await userEvent.fill(target, "-2");
    expect(button("Save").disabled).toBe(true);
  });

  it("disables Task hours and opens the guide by anchor", async () => {
    const onOpenGuide = vi.fn();
    await render({ taskHoursAvailable: false, onOpenGuide });
    expect(
      host!.querySelectorAll<HTMLElement>("[role=radio]")[1]!.getAttribute("aria-disabled"),
    ).toBe("true");
    await userEvent.click(button("Why is Task hours unavailable?"));
    expect(onOpenGuide).toHaveBeenCalledWith("why-is-task-hours-unavailable");
  });

  it("shows the Microsoft link and the refusal", async () => {
    await render({ refusal: "Locked.", value: { ...value, mode: "taskHours" } });
    expect(host!.querySelector("a")?.getAttribute("href")).toContain("set-capacity");
    expect(host!.querySelector("[role=alert]")?.textContent).toContain("Locked.");
  });

  it("adds, reorders and removes activity rules and saves them in order", async () => {
    const onSave = vi.fn();
    const onNeedRuleValues = vi.fn();
    await render({
      onSave,
      onNeedRuleValues,
      requirementPlural: "User Stories",
      activities: ["Development", "Design"],
      unmatched: 4,
      value: { ...value, mode: "pbiEstimates", activityRules: [{ source: "tag", value: "a" }] },
    });
    expect(host!.textContent).toContain("4 User Stories and Bugs");
    await userEvent.click(button("+ Add rule"));
    const second = host!.querySelector<HTMLInputElement>('input[aria-label="Value of rule 2"]')!;
    expect(button("Save").disabled).toBe(true);
    await userEvent.fill(second, "b");
    await userEvent.click(host!.querySelector('[aria-label="Activity of rule 2"]')!);
    await userEvent.click(
      [...document.querySelectorAll('[role="option"]')].find((o) => o.textContent === "Design")!,
    );
    await userEvent.click(host!.querySelector('button[aria-label="Move rule 2 up"]')!);
    await userEvent.click(button("Pick value of rule 1"));
    expect(onNeedRuleValues).toHaveBeenCalledWith("tag", undefined);
    await userEvent.keyboard("{Escape}");
    await userEvent.click(host!.querySelector('button[aria-label="Remove rule 2"]')!);
    await userEvent.click(button("Save"));
    expect(onSave.mock.calls[0]![0].activityRules).toEqual([
      { source: "tag", value: "b", activity: "Design" },
    ]);
  });
});

describe("CapacitySettings known values", () => {
  const known = () =>
    document.querySelector<HTMLElement>('[role=dialog][aria-label="Known values"]');
  const ruleValue = (n: number) =>
    host!.querySelector<HTMLInputElement>(`input[aria-label="Value of rule ${String(n)}"]`)!;
  const open = async (onCancel = vi.fn()) => {
    await render({
      onCancel,
      activities: ["Development"],
      ruleValues: (_source, field) => ({
        status: "ready",
        values: field ? ["Web"] : ["api", "backend", "Custom.Component"],
      }),
      value: {
        ...value,
        mode: "pbiEstimates",
        activityRules: [
          { source: "field", field: "Custom.Area", value: "x" },
          { source: "tag", value: "b" },
        ],
      },
    });
    await wait(300);
    return onCancel;
  };

  it("opens over the form without moving it, and picks a value", async () => {
    const onCancel = await open();
    // Between the rows: the click itself may scroll the form.
    const gap = () =>
      ruleValue(2).getBoundingClientRect().top - ruleValue(1).getBoundingClientRect().top;
    const before = gap();
    const pick = button("Pick value of rule 1");
    await userEvent.click(pick);
    await wait(300);
    expect(gap()).toBeCloseTo(before, 0);
    expect(known()!.getBoundingClientRect().height).toBeGreaterThan(0);
    expect(known()!.contains(document.activeElement)).toBe(true);
    // Not clipped by, or under, the settings panel.
    const row = [...known()!.querySelectorAll("button")].find((b) => b.textContent === "Web")!;
    const box = row.getBoundingClientRect();
    expect(row.contains(document.elementFromPoint(box.left + 8, box.top + box.height / 2))).toBe(
      true,
    );
    await userEvent.click(row);
    await wait(400);
    expect(ruleValue(1).value).toBe("Web");
    expect(known()).toBeNull();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("puts the field of a Field rule on its own line, over value and activity", async () => {
    await open();
    const box = (label: string) =>
      host!.querySelector(`[aria-label="${label}"]`)!.getBoundingClientRect();
    const field = box("Field of rule 1");
    const val = box("Value of rule 1");
    const activity = box("Activity of rule 1");
    expect(val.top).toBeGreaterThanOrEqual(field.bottom);
    expect(field.width).toBeGreaterThan(val.width);
    expect(field.left).toBeCloseTo(val.left, 0);
    expect(activity.top).toBeCloseTo(val.top, 0);
    expect(activity.left).toBeCloseTo(box("Activity of rule 2").left, 0);
    expect(box("Remove rule 1").left).toBeCloseTo(box("Remove rule 2").left, 0);
    // One group: its lines are closer to each other than to the next rule.
    expect(box("Value of rule 2").top - val.bottom).toBeGreaterThan(val.top - field.bottom);
    // Only the wrong input is marked: the field is not among the known ones.
    expect(ruleValue(1).getAttribute("aria-invalid")).not.toBe("true");
    expect(
      host!.querySelector('[aria-label="Field of rule 1"]')!.getAttribute("aria-invalid"),
    ).toBe("true");
  });

  it("Escape, the button and a press on the form close only the values", async () => {
    const onCancel = await open();
    const toggle = async (name: string) => {
      await userEvent.click(button(name));
      await wait(400);
    };
    await toggle("Pick value of rule 1");
    await userEvent.keyboard("{Escape}");
    await wait(400);
    expect(known()).toBeNull();
    await toggle("Pick value of rule 1");
    expect(known()).not.toBeNull();
    await toggle("Pick value of rule 1");
    expect(known()).toBeNull();
    await toggle("Pick value of rule 1");
    await toggle("Pick field of rule 1");
    expect(known()!.textContent).toContain("Custom.Component");
    await userEvent.click(document.querySelector("h3")!);
    await wait(400);
    expect(known()).toBeNull();
    expect(onCancel).not.toHaveBeenCalled();
  });
});

describe("CapacitySettings popover", () => {
  const tall: ProjectCapacity = {
    mode: "pbiEstimates",
    conversion: { kind: "ratio", unitsPerDay: 1, focus: 1, hoursPerDay: 8 },
    activityRules: Array.from({ length: 12 }, (_, i) => ({
      source: "tag" as const,
      value: `tag-${String(i)}`,
    })),
  };
  const find = (name: string) =>
    [...document.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent === name)!;
  const scroller = (within: Element) =>
    [...within.querySelectorAll<HTMLElement>("div")].find(
      (d) => getComputedStyle(d).overflowY === "auto" && d.scrollHeight > d.clientHeight,
    );

  it("the form scrolls; the title and Save stay in the window; one dialog", async () => {
    await render({ value: tall, activities: ["Development"] });
    await wait(300);
    const panel = document.querySelector<HTMLElement>("[role=dialog]")!;
    expect(panel.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight);
    expect(find("Save").getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight);
    expect(panel.querySelector("h3")!.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
    expect(scroller(panel)).toBeDefined();
    expect(document.querySelectorAll("[role=dialog]")).toHaveLength(1);
  });

  it("a Select inside does not close it, and Escape in an open Select closes just the Select", async () => {
    const onCancel = vi.fn();
    await render({ value: tall, activities: ["Development"], onCancel });
    await wait(300);
    const field = () => document.querySelector('[id$="-field"]')!;
    await userEvent.click(field());
    await wait(200);
    expect(field().getAttribute("aria-expanded")).toBe("true");
    await userEvent.keyboard("{Escape}");
    await wait(300);
    expect(field().getAttribute("aria-expanded")).toBe("false");
    expect(onCancel).not.toHaveBeenCalled();
    await userEvent.click(field());
    await wait(200);
    await userEvent.click(
      [...document.querySelectorAll('[role="option"]')].find((o) => o.textContent === "Size")!,
    );
    await wait(300);
    expect(onCancel).not.toHaveBeenCalled();
    expect(document.querySelector("[role=dialog]")).not.toBeNull();
  });
});
