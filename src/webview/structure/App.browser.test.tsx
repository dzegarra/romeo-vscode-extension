import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import "./page.css";
import { installHarness } from "../testing/harness.ts";
import { App } from "./App.tsx";
import { MODEL } from "./fixtures.ts";

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

async function draw() {
  const h = installHarness();
  host = document.createElement("div");
  host.style.width = "600px";
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<App />));
  await act(async () => {
    h.send({ type: "connection", signedIn: true, project: "P" });
    h.send({ type: "model", seq: 0, model: MODEL });
  });
  return h;
}

describe("structure page (049 T009)", () => {
  it("asks for the model, hides past sprints and shows them with Show past", async () => {
    const h = await draw();
    expect(h.posted).toContainEqual({ type: "ready" });
    // Sprint 19 is past and nobody's current sprint: hidden. Sprint 21 is past but current: stays.
    expect(host!.textContent).not.toContain("Sprint 19");
    expect(host!.textContent).toContain("Sprint 21");
    await userEvent.click(host!.querySelector<HTMLInputElement>('input[type="checkbox"]')!);
    expect(host!.textContent).toContain("Sprint 19");
  });

  it("switches to Areas and posts refresh", async () => {
    const h = await draw();
    await userEvent.click([...host!.querySelectorAll<HTMLElement>('[role="tab"]')][1]!);
    expect(host!.textContent).toContain("Storefront");
    await userEvent.click(host!.querySelector<HTMLElement>('button[aria-label="Refresh"]')!);
    expect(h.posted).toContainEqual({ type: "refresh" });
  });

  it("Only rows with a hint keeps the rows with a hint and their parents", async () => {
    await draw();
    await userEvent.click([...host!.querySelectorAll<HTMLElement>('[role="tab"]')][1]!);
    expect(host!.textContent).toContain("Storefront");
    const box = [...host!.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find((i) =>
      i.parentElement?.textContent?.includes("Only rows with a hint"),
    )!;
    await userEvent.click(box);
    expect(host!.textContent).not.toContain("Storefront");
    expect(host!.textContent).toContain("Legacy");
    expect(host!.textContent).toContain("Admin");
  });

  it("shows the no-teams state with the tabs kept", async () => {
    const h = installHarness();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root!.render(<App />));
    await act(async () => {
      h.send({ type: "connection", signedIn: true, project: "P" });
      h.send({ type: "model", seq: 0, model: { ...MODEL, teams: [] } });
    });
    expect(host.textContent).toContain("This project has no teams");
    expect(host.querySelectorAll('[role="tab"]').length).toBe(2);
  });
});
