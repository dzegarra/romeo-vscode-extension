import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../../tokens.css";
import { Agile, DateFieldProblems } from "./PlannerOptions.stories.tsx";
import { PlannerOptions } from "./PlannerOptions.tsx";

let host: HTMLDivElement | undefined;

afterEach(() => {
  host?.remove();
  host = undefined;
});

async function render(args: Parameters<typeof PlannerOptions>[0]) {
  host = document.createElement("div");
  document.body.append(host);
  await act(async () => createRoot(host!).render(<PlannerOptions {...args} />));
}

describe("PlannerOptions date field notes", () => {
  it("shows one note per line", async () => {
    await render(DateFieldProblems.args as Parameters<typeof PlannerOptions>[0]);
    const items = [...host!.querySelectorAll("li")].map((li) => li.textContent);
    expect(items).toEqual(DateFieldProblems.args!.dateFieldProblems);
  });
  it("shows none without problems", async () => {
    await render(Agile.args as Parameters<typeof PlannerOptions>[0]);
    expect(host!.querySelector("li")).toBeNull();
  });
});

describe("PlannerOptions Generic links (034)", () => {
  it("is a switch that reflects the value and sends the change", async () => {
    const sent: unknown[] = [];
    const args = {
      ...(Agile.args as Parameters<typeof PlannerOptions>[0]),
      value: { ...Agile.args!.value!, genericLinks: false },
      onChange: (o: unknown) => sent.push(o),
    };
    await render(args);
    const sw = [...host!.querySelectorAll("label")]
      .filter((l) => l.textContent === "Generic links")
      .map((l) => document.getElementById(l.htmlFor))[0];
    expect(sw).not.toBeNull();
    // The kit Switch keeps its state on a hidden checkbox (the label points at it).
    expect((sw as HTMLInputElement).checked).toBe(false);
    await act(async () => sw!.click());
    expect(sent).toEqual([{ name: "genericLinks", value: true }]);
  });
});
