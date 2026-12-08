import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../tokens.css";
import "./page.css";
import { installHarness } from "../testing/harness.ts";
import type { TimelineModel } from "../timelineProtocol.ts";
import { App } from "./App.tsx";
import { IRIS_PERSON, READY, WHOLE_TEAM_READY } from "./fixtures.ts";

// 037 FR-006: 500 rows (Mine) and 500 people (Whole team): fewer than 100 rows mounted; scrolling mounts the others.

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

const MANY = 500;
const withId = <T extends { id: string }>(x: T, i: number): T => ({ ...x, id: `${x.id}-${i}` });

const MINE: TimelineModel = {
  ...READY,
  sections: READY.sections.map((s, n) =>
    n === 0
      ? {
          ...s,
          rows: Array.from({ length: MANY }, (_, i) => withId(READY.sections[0]!.rows[0]!, i)),
        }
      : s,
  ),
};
const TEAM: TimelineModel = {
  ...WHOLE_TEAM_READY,
  personSections: Array.from({ length: MANY }, (_, i) => ({
    ...withId(IRIS_PERSON, i),
    name: `Person ${String(i).padStart(3, "0")}`,
  })),
};

async function mount(model: TimelineModel) {
  const h = installHarness();
  host = document.createElement("div");
  host.style.width = "1200px";
  host.style.height = "700px";
  host.style.display = "flex";
  host.style.flexDirection = "column";
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<App />));
  await act(async () => h.send({ type: "model", seq: 0, model }));
}

const scrollTo = async (top: number) => {
  const scroller = host!.querySelector<HTMLElement>(".tl-scroll")!;
  await act(async () => {
    scroller.scrollTop = top;
    scroller.dispatchEvent(new Event("scroll"));
  });
  await act(async () => new Promise((r) => setTimeout(r, 200)));
  return scroller;
};

describe("timeline with 500 rows", () => {
  it("Mine: mounts the rows in view, and the right ones after a scroll", async () => {
    await mount(MINE);
    const rows = () => host!.querySelectorAll("[data-row-id]");
    expect(rows().length).toBeGreaterThan(0);
    expect(rows().length).toBeLessThan(100);
    expect(host!.querySelector(`[data-row-id="${MINE.sections[0]!.rows[0]!.id}"]`)).not.toBeNull();
    const last = `${READY.sections[0]!.rows[0]!.id}-${MANY - 1}`;
    expect(host!.querySelector(`[data-row-id="${last}"]`)).toBeNull();
    const scroller = await scrollTo(1e7);
    await scrollTo(scroller.scrollHeight);
    expect(rows().length).toBeLessThan(100);
    expect(host!.querySelector(`[data-row-id="${last}"]`)).not.toBeNull();
    expect(host!.querySelector(`[data-row-id="${MINE.sections[0]!.rows[0]!.id}"]`)).toBeNull();
  });

  it("Whole team: mounts the people in view, and the right ones after a scroll", async () => {
    await mount(TEAM);
    const people = () => host!.querySelectorAll("[data-person]");
    expect(people().length).toBeGreaterThan(0);
    expect(people().length).toBeLessThan(100);
    expect(host!.textContent).toContain("Person 000");
    expect(host!.textContent).not.toContain("Person 499");
    const scroller = await scrollTo(1e7);
    await scrollTo(scroller.scrollHeight);
    expect(people().length).toBeLessThan(100);
    expect(host!.textContent).toContain("Person 499");
    expect(host!.textContent).not.toContain("Person 000");
  });
});
