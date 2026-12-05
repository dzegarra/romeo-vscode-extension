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
