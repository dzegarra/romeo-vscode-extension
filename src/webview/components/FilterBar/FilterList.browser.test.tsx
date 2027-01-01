import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../../fonts.ts";
import "../../tailwind.css";
import "../../tokens.css";
import { ADDED, OFFERED, PROPERTIES, UNREAD } from "./filterFixtures.stories.ts";
import { Bar, type BarProps } from "./storyBar.tsx";

// 062 FR-019 to FR-024: the list of properties, each one's values and More filters….
let root: Root | undefined;
let el: HTMLDivElement | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  el?.remove();
  el = root = undefined;
});

async function draw(props: BarProps = {}) {
  el = document.createElement("div");
  el.style.width = "480px";
  document.body.append(el);
  root = createRoot(el);
  await act(async () => root!.render(<Bar {...props} />));
  await document.fonts.ready;
  return el.querySelector<HTMLButtonElement>('button[aria-label="Choose filters"]')!;
}

const click = (node: HTMLElement) => act(() => userEvent.click(node));
const press = (keys: string) => act(() => userEvent.keyboard(keys));
const panel = () => document.querySelector<HTMLElement>('[role="dialog"]');
const property = (id: string) => panel()!.querySelector<HTMLElement>(`[data-property="${id}"]`)!;
const boxes = () => [...panel()!.querySelectorAll<HTMLElement>('[role="checkbox"]')];
const names = () => boxes().map((box) => box.closest("label")!.textContent);
const button = (text: string) =>
  [...panel()!.querySelectorAll("button")].find((b) => (b.ariaLabel ?? b.textContent) === text)!;

const token = () => el!.querySelector<HTMLButtonElement>('button[aria-label^="Filtered by"]');

describe("FilterList", () => {
  it("stays open while ticking, and each row says what is ticked", async () => {
    const funnel = await draw();
    await click(funnel);
    expect(property("type").offsetWidth).toBe(296);
    await click(property("type"));
    await click(boxes()[0]!);
    await click(boxes()[1]!);
    expect(token()!.ariaLabel).toBe("Filtered by Type");
    await click(button("All properties"));
    expect(property("type").textContent).toBe("TypeEpic, Feature");
    await click(property("state"));
    await click(boxes()[0]!);
    expect(token()!.ariaLabel).toBe("Filtered by Type, State");
    await click(button("Clear"));
    expect(token()!.ariaLabel).toBe("Filtered by Type");
    expect(panel()).not.toBeNull();
    expect(document.activeElement).toBe(button("All properties"));
  });

  it("works with the keyboard, from the funnel to a value and back", async () => {
    const funnel = await draw();
    funnel.focus();
    await press("{Enter}");
    await expect.poll(() => document.activeElement).toBe(property("type"));
    await press("{Enter}");
    await expect.poll(() => document.activeElement).toBe(boxes()[0]);
    await press(" ");
    expect(boxes()[0]!.ariaChecked).toBe("true");
    button("All properties").focus();
    await press("{Enter}");
    await expect.poll(() => document.activeElement).toBe(property("type"));
    await press("{Escape}");
    await expect.poll(panel).toBeNull();
    await expect.poll(() => document.activeElement).toBe(funnel);
  });

  it("puts what was ticked at open first in a long list, moves nothing and searches", async () => {
    await draw({ view: "tags", filters: [{ property: "tags", values: ["web"] }] });
    await expect.poll(panel).not.toBeNull();
    expect(names()[0]).toBe("web14");
    expect(names().at(-1)).toBe("None18");
    await click(boxes()[2]!);
    expect(names().slice(0, 3)).toEqual(["web14", "accessibility3", "api21"]);
    const search = panel()!.querySelector<HTMLInputElement>('input[type="search"]')!;
    await act(() => userEvent.fill(search, "DOC"));
    expect(names()).toEqual(["docs2"]);
    await act(() => userEvent.fill(search, "infra"));
    expect(panel()!.querySelector('[role="status"]')!.textContent).toBe("No tag matches “infra”.");
    // Esc empties the search first.
    search.focus();
    await press("{Escape}");
    expect(panel()).not.toBeNull();
    expect(search.value).toBe("");
  });

  it("takes a number range, and says when From is after To", async () => {
    await draw({ view: "effort" });
    await expect.poll(panel).not.toBeNull();
    const [from, to] = [
      ...panel()!.querySelectorAll<HTMLInputElement>('input[inputmode="decimal"]'),
    ];
    await act(() => userEvent.fill(from!, "8"));
    await act(() => userEvent.fill(to!, "5"));
    expect(panel()!.querySelector('[role="alert"]')!.textContent).toContain("From is after To");
    expect(from!.getAttribute("aria-invalid")).toBe("true");
    await act(() => userEvent.fill(to!, "13"));
    expect(panel()!.querySelector('[role="alert"]')).toBeNull();
    await click(button("All properties"));
    expect(property("effort").textContent).toBe("Effort8–13");
    await click(property("effort"));
    await click(button("Clear"));
    expect(
      [...panel()!.querySelectorAll<HTMLInputElement>('input[inputmode="decimal"]')]
        .map((i) => i.value)
        .join(""),
    ).toBe("");
  });

  it("removes a property from the list with the keyboard, moving no row (FR-024)", async () => {
    await draw({
      view: "list",
      filters: [
        { property: "type", values: ["Bug"] },
        { property: "tags", values: ["api", "web", "data", "docs"] },
      ],
    });
    await expect.poll(panel).not.toBeNull();
    const top = () => property("effort").parentElement!.offsetTop;
    const before = top();
    expect(property("tags").querySelector("u")!.textContent).toBe("+2");
    expect(property("tags").title).toBe("Tags: api, data, docs, web");
    property("type").focus();
    await press("{Tab}");
    const remove = button("Stop filtering by Type");
    expect(document.activeElement).toBe(remove);
    // The × sits on the row's middle.
    const middle = (node: Element) => {
      const box = node.getBoundingClientRect();
      return box.top + box.height / 2;
    };
    expect(middle(remove)).toBeCloseTo(middle(property("type")), 2);
    await press("{Enter}");
    expect(document.activeElement).toBe(property("type"));
    expect(property("type").textContent).toBe("Type");
    expect(top()).toBe(before);
  });

  it("does not take as filtered what is not applied, and says why in its row", async () => {
    await draw({
      properties: [...PROPERTIES, ...UNREAD],
      view: "list",
      filters: [
        { property: "effort", values: [], from: 8, to: 5 },
        { property: "field:Priority", values: ["1"] },
        { property: "field:Severity", values: ["2"] },
      ],
    });
    await expect.poll(panel).not.toBeNull();
    expect(token()).toBeNull();
    expect(property("effort").textContent).toBe("EffortRange not valid");
    expect(property("field:Priority").textContent).toBe("PriorityReading…");
    expect(property("field:Severity").textContent).toBe("SeverityValues not read");
  });

  it("names the filters in the tooltip: long values in their column, badges drawn", async () => {
    const long = "checkout and payments for saved cards and wallets ".repeat(3).trim();
    await draw({
      filters: [
        { property: "tags", values: [long, "api", "web"] },
        { property: "badges", values: ["late", "sprint", "same"] },
      ],
    });
    await act(() => userEvent.hover(token()!));
    await expect.poll(() => document.querySelector('[role="tooltip"] dl')).not.toBeNull();
    const list = document.querySelector('[role="tooltip"] dl')!;
    const [tags, badges] = [...list.querySelectorAll("dd")];
    expect(tags!.textContent).toContain("web");
    expect(badges!.getBoundingClientRect().left).toBe(tags!.getBoundingClientRect().left);
    expect(badges!.children).toHaveLength(3);
  });

  it("opens More filters…, adds a field and removes it (FR-019, FR-020)", async () => {
    await draw({ view: "list", fields: { state: "ready", offered: OFFERED } });
    await expect.poll(panel).not.toBeNull();
    const more = () =>
      [...panel()!.querySelectorAll("button")].find((b) => b.textContent === "More filters…")!;
    more().focus();
    await press("{Enter}");
    const search = () => panel()!.querySelector<HTMLInputElement>('input[type="search"]')!;
    await expect.poll(() => document.activeElement).toBe(search());
    await act(() => userEvent.fill(search(), "severity"));
    await click(button("SeverityPicklist"));
    // The board has not listed it yet: its values are being read.
    expect(panel()!.textContent).toContain("Reading the values…");
    await click(button("Remove from the list"));
    await expect.poll(() => document.activeElement).toBe(more());
  });

  it("takes a date range", async () => {
    await draw({ properties: [...PROPERTIES, ...ADDED], view: "field:Target" });
    await expect.poll(panel).not.toBeNull();
    const [from, to] = [...panel()!.querySelectorAll<HTMLInputElement>('input[type="date"]')];
    await act(() => userEvent.fill(from!, "2027-03-12"));
    await act(() => userEvent.fill(to!, "2027-02-01"));
    expect(panel()!.querySelector('[role="alert"]')!.textContent).toContain("From is after To");
    await act(() => userEvent.fill(from!, ""));
    await click(button("All properties"));
    expect(property("field:Target").textContent).toBe("Target Dateuntil 1 Feb");
  });
});
