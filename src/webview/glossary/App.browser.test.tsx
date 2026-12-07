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

describe("glossary page: Fields (030 T006)", () => {
  it("copies the reference name on Enter and shows Copied", async () => {
    const h = installHarness();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root!.render(<App />));
    await act(async () => {
      h.send({ type: "connection", signedIn: true, project: "P" });
      h.send({
        type: "model",
        seq: 0,
        model: {
          project: "P",
          chosen: "Bug",
          types: {
            state: "ready",
            items: [{ name: "Bug", hidden: false, disabled: false, states: [] }],
          },
          fields: {
            Bug: {
              state: "ready",
              items: [
                {
                  label: "Title",
                  referenceName: "System.Title",
                  kind: "string",
                  picklist: false,
                  required: true,
                },
              ],
            },
          },
          boards: { state: "loading" },
          tags: { state: "loading" },
          teams: { state: "loading" },
        },
      });
    });
    const name = host.querySelector<HTMLElement>(".gl-ref")!;
    expect(host.textContent).toContain("Required");
    name.focus();
    await userEvent.keyboard("{Enter}");
    expect(h.posted).toContainEqual({ type: "copy", text: "System.Title" });
    await act(async () => h.send({ type: "copied", text: "System.Title" }));
    expect(host.querySelector('[role="status"]')?.textContent).toBe("Copied System.Title");
  });
});

describe("glossary page: search (030 T011)", () => {
  it("asks for all types once, groups matches by type and clears back", async () => {
    const h = installHarness();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root!.render(<App />));
    const field = (label: string, ref: string) => ({
      label,
      referenceName: ref,
      kind: "string",
      picklist: false,
      required: false,
    });
    await act(async () => {
      h.send({ type: "connection", signedIn: true, project: "P" });
      h.send({
        type: "model",
        seq: 0,
        model: {
          project: "P",
          chosen: "Bug",
          types: {
            state: "ready",
            items: ["Bug", "Task"].map((name) => ({
              name,
              hidden: false,
              disabled: false,
              states: [],
            })),
          },
          fields: {
            Bug: { state: "ready", items: [field("Title", "System.Title")] },
            Task: { state: "ready", items: [field("Remaining", "Microsoft.Remaining")] },
          },
          boards: { state: "ready", items: [] },
          tags: { state: "loading" },
          teams: { state: "loading" },
        },
      });
    });
    const input = host.querySelector<HTMLInputElement>("input")!;
    input.focus();
    await userEvent.keyboard("remain");
    expect(h.posted.filter((m) => (m as { type: string }).type === "loadAllTypes")).toHaveLength(1);
    expect(host.textContent).toContain("Microsoft.Remaining");
    expect(host.textContent).not.toContain("System.Title");
    await userEvent.clear(input);
    await userEvent.keyboard("zzzz");
    expect(host.textContent).toContain("No match");
    await userEvent.clear(input);
    expect(host.textContent).toContain("System.Title");
    expect(host.querySelector("select")?.value).toBe("Bug");
  });
});

describe("glossary page: values and tags (030 T012)", () => {
  it("unfolds a picklist with values, lists tags, and opens a value match", async () => {
    const h = installHarness();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root!.render(<App />));
    const row = (label: string, ref: string, values?: string[]) => ({
      label,
      referenceName: ref,
      kind: "string",
      picklist: true,
      required: false,
      ...(values ? { values } : {}),
    });
    await act(async () => {
      h.send({ type: "connection", signedIn: true, project: "P" });
      h.send({
        type: "model",
        seq: 0,
        model: {
          project: "P",
          chosen: "Bug",
          types: {
            state: "ready",
            items: [{ name: "Bug", hidden: false, disabled: false, states: [] }],
          },
          fields: {
            Bug: {
              state: "ready",
              items: [
                row("Squad", "Custom.Squad", ["Payments", "Growth"]),
                row("Area", "Custom.Area"),
              ],
            },
          },
          boards: { state: "ready", items: [] },
          tags: { state: "ready", items: ["repro", "ux"] },
          teams: { state: "ready", items: ["Mobile Apps"] },
        },
      });
    });
    const toggles = host.querySelectorAll<HTMLButtonElement>(".gl-unfold");
    expect(toggles).toHaveLength(1);
    expect(host.textContent).not.toContain("Payments");
    toggles[0]!.focus();
    await userEvent.keyboard("{Enter}");
    expect(host.textContent).toContain("Payments");
    expect(host.textContent).toContain("repro");
    expect(host.textContent).toContain("Mobile Apps");
    expect(host.textContent).toContain("romeo-azdo.teams.colors");
    await userEvent.click(host.querySelector<HTMLElement>('[title="Copy the value"]')!);
    expect(h.posted).toContainEqual({ type: "copy", text: "Payments" });
    await userEvent.click(toggles[0]!);
    expect(host.textContent).not.toContain("Payments");
    const input = host.querySelector<HTMLInputElement>("input")!;
    input.focus();
    await userEvent.keyboard("growth");
    expect(host.textContent).toContain("Growth");
    expect(host.textContent).toContain("No match");
  });
});
