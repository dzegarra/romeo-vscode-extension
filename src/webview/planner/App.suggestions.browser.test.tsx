import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import "./page.css";
import { measureRenders, takeRenderCounts } from "../pageStore.ts";
import { installHarness, type Harness } from "../testing/harness.ts";
import type { PlannerHostMessage } from "../plannerProtocol.ts";
import { App } from "./App.tsx";
import {
  LINKED,
  SUGGESTIONS,
  TODAY,
  planModelMessage,
  planModelOf,
  suggestionAnswer,
} from "./fixtures.ts";

// The Suggestions sidebar of the planner page (043) in a real browser, at the planner's 700 px.

let root: Root | undefined;
let host: HTMLDivElement | undefined;

const UNLOCKED: PlannerHostMessage = { type: "lockState", locked: false, remainingMinutes: 9 };

async function mount(h: Harness, messages: PlannerHostMessage[]) {
  host = document.createElement("div");
  host.style.width = "700px";
  host.style.height = "640px";
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<App today={TODAY} />));
  await send(h, ...messages);
}
const send = async (h: Harness, ...messages: PlannerHostMessage[]) => {
  for (const m of messages) await act(async () => h.send(m));
};

afterEach(async () => {
  measureRenders(false);
  await act(async () => root?.unmount());
  host?.remove();
});

const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  host!.querySelector<T>(selector);
const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => (el as HTMLElement).click());
};
const button = (text: string) =>
  [...host!.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
const toggle = () => $('button[data-tool^="suggestions"]');
const panel = () => $('aside[aria-label="Suggestions"]');
const board = () => $(".pl-scroll")!;
const card = (n: number) => $(`article[aria-label="Suggestion ${String(n)}"] button`);
const posted = <T extends string>(h: Harness, type: T) =>
  (h.posted as { type: string; [key: string]: unknown }[]).filter((m) => m.type === type);
const text = () => host!.textContent ?? "";
const preview = () => $("[data-preview]");
const radio = (index: number) => host!.querySelectorAll<HTMLElement>('[role="radio"]')[index]!;

describe("Suggestions on the planner page (043)", () => {
  it("fixes a late dependency in three clicks: open, select, apply (SC-001)", async () => {
    const h = installHarness();
    await mount(h, [...LINKED, UNLOCKED, SUGGESTIONS]);
    await click(toggle());
    expect(posted(h, "suggestionsOpen")).toEqual([{ type: "suggestionsOpen", visible: true }]);
    await click(card(1));
    const [asked] = posted(h, "selectSuggestion");
    expect(asked).toMatchObject({ key: "dependency:104>303", option: 0 });
    await send(h, suggestionAnswer(asked!["seq"] as number));
    expect(preview()).not.toBeNull();
    await click(button("Apply"));
    expect(posted(h, "applySuggestion")).toEqual([
      { type: "applySuggestion", key: "dependency:104>303", option: 0, signature: "writes-303" },
    ]);
    // The write's own reload comes before its answer.
    const moved = planModelMessage({
      ...planModelOf(LINKED),
      plan: suggestionAnswer(1).preview!,
    });
    await send(
      h,
      { type: "loading", loading: true },
      moved,
      { ...SUGGESTIONS, items: SUGGESTIONS.items.slice(1) },
      { type: "loading", loading: false },
      { type: "suggestionApplied", key: "dependency:104>303", group: "g", at: Date.now() },
    );
    expect(text()).toContain("Applied at");
    expect(preview()).toBeNull();
    await send(h, { type: "loading", loading: true });
    expect(text()).not.toContain("Applied at");
  });

  it("ignores late answers, and asks again when the plan changes", async () => {
    const h = installHarness();
    await mount(h, [...LINKED, UNLOCKED, SUGGESTIONS]);
    await click(toggle());
    await click(card(1));
    const seq = () => posted(h, "selectSuggestion").at(-1)!["seq"] as number;
    const first = seq();
    await act(async () => userEvent.click(radio(1)));
    await send(h, suggestionAnswer(first));
    expect(preview()).toBeNull();
    expect(text()).toContain("Reading…");

    await act(async () => userEvent.click(radio(0)));
    await send(h, suggestionAnswer(seq()));
    expect(preview()).not.toBeNull();
    const before = seq();
    const model = planModelOf(LINKED);
    await send(
      h,
      planModelMessage({
        ...model,
        plan: {
          ...model.plan,
          items: model.plan.items.map((i) => (i.id === 105 ? { ...i, title: "Renamed" } : i)),
        },
      }),
    );
    expect(preview()).toBeNull();
    expect(seq()).toBeGreaterThan(before);
    expect(posted(h, "selectSuggestion").at(-1)).toMatchObject({ option: 0 });
  });

  it("keeps the preview while locked, with Apply off", async () => {
    const h = installHarness();
    await mount(h, [...LINKED, SUGGESTIONS]);
    await click(toggle());
    await click(card(1));
    await send(h, suggestionAnswer(1));
    expect(preview()).not.toBeNull();
    expect(button("Edit plan to apply")?.disabled).toBe(true);
  });

  it("takes turns with Changes, and closes with Escape", async () => {
    const h = installHarness();
    await mount(h, [
      ...LINKED,
      SUGGESTIONS,
      {
        type: "changes",
        groups: [
          {
            id: "g0",
            at: TODAY * 86_400_000,
            title: "Move",
            lines: [{ id: 105, field: "Iteration", old: "Sprint 2", new: "Sprint 3", rev: 3 }],
            state: "applied",
          },
        ],
      },
    ]);
    const changes = () => $('button[data-tool="changes"]') ?? $('button[title^="Changes"]');
    const log = () => document.body.textContent?.includes("1 change");
    await click(toggle());
    await click(changes());
    expect(panel()).toBeNull();
    expect(log()).toBe(true);
    expect(posted(h, "suggestionsOpen").at(-1)).toMatchObject({ visible: false });
    await click(toggle());
    expect(panel()).not.toBeNull();
    await expect.poll(log).toBe(false);
    await act(async () => userEvent.keyboard("{Escape}"));
    expect(panel()).toBeNull();
  });

  it("narrows only the board, keeps the day at its left and reaches the last sprint", async () => {
    const h = installHarness();
    await mount(h, [...LINKED, SUGGESTIONS]);
    await act(async () => board().scrollTo({ left: 200, behavior: "instant" }));
    const wide = board().clientWidth;
    await click(toggle());
    expect(board().scrollLeft).toBe(200);
    expect(board().clientWidth).toBe(wide - 380);
    expect($(".pl-head")!.getBoundingClientRect().width).toBe(700);
    expect(board().getBoundingClientRect().right).toBeLessThanOrEqual(
      panel()!.getBoundingClientRect().left,
    );
    await act(async () => board().scrollTo({ left: 1e6, behavior: "instant" }));
    expect(board().scrollWidth - board().scrollLeft).toBeLessThanOrEqual(board().clientWidth + 1);
    await act(async () => board().scrollTo({ left: 200, behavior: "instant" }));
    await click($('button[aria-label="Close"]'));
    expect(board().scrollLeft).toBe(200);
    expect(board().clientWidth).toBe(wide);
  });

  it("opens with no card drawn again", async () => {
    const h = installHarness();
    await mount(h, [...LINKED, SUGGESTIONS]);
    await act(() => new Promise((done) => setTimeout(done, 300)));
    measureRenders(true);
    await click(toggle());
    await act(() => new Promise((done) => setTimeout(done, 300)));
    expect(takeRenderCounts()["Plan.Card"] ?? 0).toBe(0);
    await act(async () => board().scrollTo({ left: 700, behavior: "instant" }));
    await expect.poll(() => $("[data-pin-bulb]")).not.toBeNull();
  });

  it("ends the preview with a click on a card of the board", async () => {
    const h = installHarness();
    await mount(h, [...LINKED, SUGGESTIONS]);
    await click(toggle());
    await click(card(1));
    await send(h, suggestionAnswer(1));
    await click($('[data-tip="epic"]'));
    expect(preview()).not.toBeNull();
    await click($('[data-tip="feature"]'));
    await click($('[data-tip="item"][data-id]'));
    expect(preview()).toBeNull();
    expect(panel()).not.toBeNull();
  });

  it("says again that it is open when the page is shown again", async () => {
    const h = installHarness("dark", { step: 2, density: "compact", suggestions: true });
    await mount(h, [...LINKED, SUGGESTIONS]);
    expect(panel()).not.toBeNull();
    expect(posted(h, "suggestionsOpen")).toEqual([{ type: "suggestionsOpen", visible: true }]);
  });
});
