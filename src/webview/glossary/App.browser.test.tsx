import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import "./page.css";
import { installHarness } from "../testing/harness.ts";
import { App } from "./App.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

const type = (name: string, states: { name: string; category: string }[] = []) => ({
  name,
  referenceName: `Custom.${name}`,
  hidden: false,
  disabled: false,
  states,
});
const field = (label: string, ref: string) => ({
  label,
  referenceName: ref,
  kind: "string",
  picklist: false,
  required: false,
});

async function mount(model: object) {
  const h = installHarness();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<App />));
  await act(async () => {
    h.send({ type: "connection", signedIn: true, project: "P" });
    h.send({ type: "model", seq: 0, model });
  });
  return h;
}

const click = async (el: Element) => {
  await act(async () => (el as HTMLElement).click());
};

describe("glossary page (053)", () => {
  it("shows the process, folds blocks, reads a type on unfold and copies names", async () => {
    const h = await mount({
      project: "P",
      process: { name: "Agile Custom", parent: "Agile" },
      types: {
        state: "ready",
        items: [
          type("Bug", [
            { name: "New", category: "Proposed" },
            { name: "Approved", category: "Proposed" },
            { name: "Active", category: "InProgress" },
          ]),
        ],
      },
      fields: { Bug: { state: "ready", items: [field("Title", "System.Title")] } },
      tags: { state: "ready", items: [] },
      teams: { state: "ready", items: ["Alpha", "Beta"] },
    });
    expect(host!.textContent).toContain("Process: Agile Custom (inherits Agile)");
    expect(host!.textContent).not.toContain("System.Title");
    const toggle = host!.querySelector<HTMLButtonElement>(".gl-block button:has(.gl-toggle)")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await click(toggle);
    expect(h.posted).toContainEqual({ type: "loadType", name: "Bug" });
    expect(host!.textContent).toContain("System.Title");
    expect(host!.querySelectorAll("th.gl-category")).toHaveLength(2);
    expect(host!.querySelector("th.gl-category")!.getAttribute("rowspan")).toBe("2");
    await click(host!.querySelector('[aria-label="Copy System.Title"]')!);
    expect(h.posted).toContainEqual({ type: "copy", text: "System.Title" });
    await click(host!.querySelector('[aria-label="Copy InProgress"]')!);
    expect(h.posted).toContainEqual({ type: "copy", text: "InProgress" });
    expect(host!.textContent).toContain("No tags in this project");
    await click([...host!.querySelectorAll("button")].find((b) => b.textContent === "Copy all")!);
    expect(h.posted).toContainEqual({ type: "copy", text: "Alpha\nBeta" });
    await act(async () => h.send({ type: "copied", text: "InProgress" }));
    expect(host!.querySelector('[role="status"]')?.textContent).toBe("Copied InProgress");
  });

  it("shows a fields error and keeps the states", async () => {
    await mount({
      project: "P",
      types: { state: "ready", items: [type("Bug", [{ name: "New", category: "Proposed" }])] },
      fields: { Bug: { state: "error" } },
      tags: { state: "loading" },
      teams: { state: "loading" },
    });
    await click(host!.querySelector(".gl-block button:has(.gl-toggle)")!);
    expect(host!.textContent).toContain("Fields could not be read.");
    expect(host!.textContent).toContain("Proposed");
  });

  it("asks for all types once when searching, and says No match", async () => {
    const h = await mount({
      project: "P",
      types: { state: "ready", items: [type("Bug"), type("Task")] },
      fields: {
        Bug: { state: "ready", items: [field("Title", "System.Title")] },
        Task: { state: "ready", items: [field("Remaining", "Microsoft.Remaining")] },
      },
      tags: { state: "ready", items: ["repro"] },
      teams: { state: "ready", items: ["Alpha"] },
    });
    const input = host!.querySelector<HTMLInputElement>("input")!;
    input.focus();
    await userEvent.keyboard("zzzz");
    expect(h.posted.filter((m) => (m as { type: string }).type === "loadAllTypes")).toHaveLength(1);
    expect(host!.textContent).toContain("No match");
    await userEvent.clear(input);
    expect(host!.textContent).toContain("repro");
  });

  it("groups blocks under level headings and notes Bug", async () => {
    await mount({
      project: "P",
      types: { state: "ready", items: [type("Task"), type("Bug")] },
      groups: [
        { name: "Tasks", types: ["Task"], bugs: [] },
        { name: "Other work item types", types: ["Bug"], bugs: ["Bug"] },
      ],
      fields: {},
      tags: { state: "ready", items: [] },
      teams: { state: "ready", items: [] },
    });
    expect([...host!.querySelectorAll(".gl-level")].map((e) => e.textContent)).toEqual([
      "Tasks",
      "Other work item types",
    ]);
    await click(host!.querySelectorAll(".gl-block button:has(.gl-toggle)")[1]!);
    expect(host!.textContent).toContain("backlog is a team setting");
  });

  it("search keeps matching blocks unfolded and rows, hides the rest, and restores folds", async () => {
    await mount({
      project: "P",
      types: {
        state: "ready",
        items: [type("Bug", [{ name: "New", category: "Proposed" }]), type("Task")],
      },
      groups: [
        { name: "Tasks", types: ["Task"], bugs: [] },
        { name: "Other work item types", types: ["Bug"], bugs: [] },
      ],
      fields: {
        Bug: { state: "ready", items: [field("Repro Steps", "X.ReproSteps"), field("Title", "T")] },
        Task: { state: "ready", items: [field("Remaining", "Microsoft.Remaining")] },
      },
      tags: { state: "ready", items: ["repro"] },
      teams: { state: "ready", items: ["Alpha"] },
    });
    const input = host!.querySelector<HTMLInputElement>("input")!;
    input.focus();
    await userEvent.keyboard("repro");
    expect(host!.querySelectorAll(".gl-block")).toHaveLength(1);
    expect(host!.querySelectorAll(".gl-level")).toHaveLength(1);
    expect(host!.textContent).toContain("X.ReproSteps");
    expect(host!.textContent).not.toContain("Title");
    expect(
      host!.querySelector(".gl-block button:has(.gl-toggle)")!.getAttribute("aria-expanded"),
    ).toBe("true");
    await userEvent.clear(input);
    expect(host!.querySelectorAll(".gl-block")).toHaveLength(2);
    expect(
      host!.querySelector(".gl-block button:has(.gl-toggle)")!.getAttribute("aria-expanded"),
    ).toBe("false");
  });
});
