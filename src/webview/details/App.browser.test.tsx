import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import "./page.css";
import { DETAILS, NEXT_STEPS, detailsStatus } from "../../../design/data.ts";
import type { DetailsViewModel } from "../detailsProtocol.ts";
import { installHarness, type Harness } from "../testing/harness.ts";
import { App } from "./App.tsx";

// The details page in a real browser (012 T030): each status, the links that post, Back and Pin.

let root: Root | undefined;
let host: HTMLDivElement | undefined;

async function mount(h: Harness, model?: DetailsViewModel) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<App />));
  if (model) await act(async () => h.send({ type: "state", model }));
}

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

const text = () => host?.textContent ?? "";

describe("details page (012 T030)", () => {
  it("says it is ready and shows loading until the model comes", async () => {
    const h = installHarness();
    await mount(h);
    expect(h.posted[0]).toEqual({ type: "ready" });
    expect(host?.querySelector('[aria-label="Loading the work item"]')).not.toBeNull();
  });

  it("draws a ready item: header, state bar, texts, tasks and fields", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    expect(host?.querySelector("h1")?.textContent).toBe("Pay with a saved card");
    expect(host?.querySelector('[aria-label="State"]')).not.toBeNull();
    expect(text()).toContain("Acceptance Criteria");
    expect(text()).toContain("Children");
    expect(text()).toContain("Call the payments API");
    expect(text()).toContain("Business Value");
  });

  it("draws the other processes' items", async () => {
    const h = installHarness();
    await mount(h, DETAILS.custom);
    expect(host?.querySelector("h1")?.textContent).toBe("Spike: points providers");
    expect(text()).toContain("Children");
    expect(text()).toContain("In Review");
  });

  it("an item that can't be read says so and retries with a reload", async () => {
    const h = installHarness();
    await mount(h, detailsStatus("unreadable"));
    expect(host?.querySelector('[role="alert"]')).not.toBeNull();
    expect(host?.textContent).toContain("#99 can’t be read");
    const retry = [...host!.querySelectorAll<HTMLElement>("button")].find(
      (b) => b.textContent === "Retry",
    )!;
    await userEvent.click(retry);
    expect(h.posted).toContainEqual({ type: "reload" });
  });

  it("signed out asks to sign in", async () => {
    const h = installHarness();
    await mount(h, detailsStatus("signedOut"));
    expect(text()).toContain("Sign in");
    const b = [...host!.querySelectorAll<HTMLElement>("button")].find(
      (x) => x.textContent === "Sign in",
    )!;
    await userEvent.click(b);
    expect(h.posted).toContainEqual({ type: "signIn" });
  });

  it("a status without a header is not drawn as an item", async () => {
    const h = installHarness();
    await mount(h, detailsStatus("loading"));
    expect(host?.querySelector("h1")).toBeNull();
  });

  it("a breadcrumb or child link posts open with its id", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    await userEvent.click(
      host!.querySelector<HTMLElement>('nav button[aria-label^="Feature 23"]')!,
    );
    expect(h.posted).toContainEqual({ type: "open", id: 23 });
    const child = [...host!.querySelectorAll<HTMLElement>("button")].find(
      (b) => b.textContent === "Call the payments API",
    )!;
    await userEvent.click(child);
    expect(h.posted).toContainEqual({ type: "open", id: 26 });
  });

  it("the side column draws Before completion, Dependencies, Details in that order", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    const heads = [...host!.querySelectorAll("aside h2")].map((e) => e.textContent ?? "");
    expect(heads[0]).toContain("Before completion");
    expect(heads[1]).toBe("Dependencies");
    expect(heads[2]).toBe("Details");
    expect(text()).toContain("risk");
    expect(text()).toContain("Acceptance Criteria is empty");
  });

  it("an item with nothing in the way says so", async () => {
    const h = installHarness();
    await mount(h, DETAILS.agile);
    expect(text()).toContain("Nothing in the way");
    expect(text()).toContain("No predecessors or successors.");
  });

  it("a click on a predecessor posts open", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    const before = host!.querySelector<HTMLElement>('[aria-labelledby="details-before-heading"]')!;
    await userEvent.click(
      [...before.querySelectorAll<HTMLElement>("button")].find((b) =>
        b.textContent?.startsWith("#28"),
      )!,
    );
    expect(h.posted).toContainEqual({ type: "open", id: 28 });
    h.posted.length = 0;
    const deps = host!.querySelector<HTMLElement>('[aria-labelledby="details-deps-heading"]')!;
    await userEvent.click(
      [...deps.querySelectorAll<HTMLElement>("button")].find((b) =>
        b.textContent?.startsWith("#31"),
      )!,
    );
    expect(h.posted).toContainEqual({ type: "open", id: 31 });
  });

  it("the Details box folds the other fields, keeps the fold in the page state and unfolds back", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    expect(text()).toContain("Show 6 more fields");
    expect(text()).not.toContain("Backlog Priority");
    const more = () =>
      [...host!.querySelectorAll<HTMLElement>("button")].find((b) =>
        b.textContent?.startsWith("Show "),
      )!;
    await userEvent.click(more());
    expect(text()).toContain("Not on the form");
    expect(text()).toContain("Backlog Priority");
    expect(more().textContent).toBe("Show fewer fields");
    expect(more().getAttribute("aria-expanded")).toBe("true");
    // A page mounted again from the saved state comes back unfolded.
    await act(async () => root?.unmount());
    host?.remove();
    await mount(h, DETAILS.scrum);
    expect(text()).toContain("Backlog Priority");
    await userEvent.click(more());
    expect(text()).not.toContain("Backlog Priority");
  });

  it("a child row draws the type tile and the state ring", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    const row = host!.querySelector<HTMLElement>(".children-row")!;
    expect(row.querySelector('[role="img"][aria-label="Task"]')).not.toBeNull();
    expect(row.querySelector('.children-state [role="img"][aria-label="Done"]')).not.toBeNull();
  });

  it("Back reads Back to the item it returns to", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    expect(host!.querySelector('button[aria-label="Back to #23"]')).not.toBeNull();
  });

  it("Back and Pin post", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    await userEvent.click(host!.querySelector<HTMLElement>('button[aria-label="Back to #23"]')!);
    expect(h.posted).toContainEqual({ type: "back" });
    await userEvent.click(host!.querySelector<HTMLElement>('button[aria-label^="Pin"]')!);
    expect(h.posted).toContainEqual({ type: "pin" });
  });

  it("a pinned page offers Unpin and posts unpin", async () => {
    const h = installHarness();
    const pinned = {
      ...DETAILS.scrum,
      nav: { canGoBack: false, pinned: true },
    };
    await mount(h, pinned);
    const btn = host!.querySelector<HTMLElement>('button[aria-label^="Unpin"]')!;
    expect(btn.getAttribute("aria-label")).toBe(
      `Unpin: let #${pinned.header!.id} follow what is opened`,
    );
    expect(btn.getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(btn);
    expect(h.posted).toContainEqual({ type: "unpin" });
    expect(h.posted).not.toContainEqual({ type: "pin" });
  });

  it("a click on another state posts moveState with the revision", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    const done = [...host!.querySelectorAll<HTMLElement>('[aria-label="State"] button')].find((b) =>
      b.textContent?.includes("Done"),
    )!;
    await userEvent.click(done);
    expect(h.posted).toContainEqual({ type: "moveState", to: "Done", rev: 7 });
  });

  const segment = (name: string) =>
    [...host!.querySelectorAll<HTMLElement>('[aria-label="State"] button')].find((b) =>
      b.textContent?.includes(name),
    )!;
  const button = (label: string) =>
    [...host!.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent === label)!;

  const confirmDone = {
    ...DETAILS.scrum,
    stateBar: {
      ...DETAILS.scrum.stateBar!,
      states: DETAILS.scrum.stateBar!.states.map((o) =>
        o.name === "Done" ? { ...o, confirm: true } : o,
      ),
    },
  };

  it("a state that asks to confirm posts moveState only after Move", async () => {
    const h = installHarness();
    await mount(h, confirmDone);
    await userEvent.click(segment("Done"));
    expect(host!.querySelector('[role="alertdialog"]')?.textContent).toContain("to Done?");
    expect(h.posted.some((m) => (m as { type: string }).type === "moveState")).toBe(false);
    await userEvent.click(button("Move"));
    expect(h.posted).toContainEqual({ type: "moveState", to: "Done", rev: 7 });
  });

  it("Cancel and Escape write nothing", async () => {
    const h = installHarness();
    await mount(h, confirmDone);
    await userEvent.click(segment("Done"));
    await userEvent.click(button("Cancel"));
    expect(host!.querySelector('[role="alertdialog"]')).toBeNull();
    await userEvent.click(segment("Done"));
    await userEvent.keyboard("{Escape}");
    expect(host!.querySelector('[role="alertdialog"]')).toBeNull();
    expect(h.posted.some((m) => (m as { type: string }).type === "moveState")).toBe(false);
  });

  it("a conflict offers Reload, which posts reload", async () => {
    const h = installHarness();
    const model = {
      ...DETAILS.scrum,
      stateBar: { ...DETAILS.scrum.stateBar!, conflict: true },
    };
    await mount(h, model);
    await userEvent.click(button("Reload"));
    expect(h.posted).toContainEqual({ type: "reload" });
  });

  it("keeps what the reader unfolded in the saved state", async () => {
    const h = installHarness("dark", {
      scroll: 0,
      folds: { Description: true },
    });
    await mount(h, DETAILS.scrum);
    await act(async () => h.send({ type: "state", model: DETAILS.scrum }));
    expect(h.saved()).toMatchObject({ folds: { Description: true } });
  });

  it("next steps: the track, the highlighted action and the linked branches", async () => {
    const h = installHarness();
    await mount(h, NEXT_STEPS.createPullRequest);
    expect(host?.querySelector('[aria-label="Track"]')).not.toBeNull();
    expect(host?.querySelector('[aria-label="Branches"]')?.children.length).toBe(2);
    expect(text()).toContain("checked out");
    const b = [...host!.querySelectorAll<HTMLElement>("button")].find(
      (x) => x.textContent === "Create pull request",
    )!;
    await userEvent.click(b);
    expect(h.posted).toContainEqual({
      type: "action",
      action: "createPullRequest",
    });
  });

  it("Reload in the more menu posts reload", async () => {
    const h = installHarness();
    await mount(h, NEXT_STEPS.createPullRequest);
    await userEvent.click(host!.querySelector('[aria-label="More actions"]')!);
    const r = [...host!.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (x) => x.textContent === "Reload",
    )!;
    await userEvent.click(r);
    expect(h.posted).toContainEqual({ type: "reload" });
  });

  it("an item not listed: no track, the more menu still opens the item on the web", async () => {
    const h = installHarness();
    await mount(h, NEXT_STEPS.notListed);
    expect(host?.querySelector('[aria-label="Track"]')).toBeNull();
    await userEvent.click(host!.querySelector('[aria-label="More actions"]')!);
    const w = [...host!.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (x) => x.textContent === "See in Azure DevOps",
    )!;
    await userEvent.click(w);
    expect(h.posted.some((m) => (m as { type: string }).type === "openWeb")).toBe(true);
  });

  it("no branch section when none is linked", async () => {
    const h = installHarness();
    await mount(h, NEXT_STEPS.createBranch);
    expect(text()).not.toContain("Branches");
    expect(host?.querySelector('[aria-label="Branches"]')).toBeNull();
  });
});
