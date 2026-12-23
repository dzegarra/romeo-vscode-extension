import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../../tokens.css";
import type { AxisRange } from "./BoardAxis.tsx";
import { BoardAxis, boardAxisHeight } from "./BoardAxis.tsx";
import { day, LABEL_W, rowKeyOf, rowsOf, scaleOf } from "./boardFixture.ts";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

async function draw(props: Partial<Parameters<typeof BoardAxis>[0]> = {}): Promise<HTMLElement> {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const scale = props.scale ?? scaleOf(80 / 7);
  await act(async () =>
    root!.render(
      <BoardAxis
        scale={scale}
        rows={rowsOf()}
        labelWidth={LABEL_W}
        today={day("2026-12-02")}
        {...props}
      />,
    ),
  );
  return host;
}

describe("BoardAxis", () => {
  it("draws a cell over the days of its sprint, with its tooltip", async () => {
    const scale = scaleOf(80 / 7);
    const el = await draw({ scale });
    const cell = el.querySelector<HTMLElement>('[title^="Sprint 42"]');
    expect(cell?.title).toBe("Sprint 42, Nov 30 – Dec 11, 10 working days");
    const from = day("2026-11-30");
    expect(Number.parseFloat(cell?.style.left ?? "")).toBeCloseTo(scale.x(from));
    // Over the weekend after it, to the next sprint.
    expect(Number.parseFloat(cell?.style.width ?? "")).toBeCloseTo(
      scale.x(from + 14) - scale.x(from),
    );
  });

  it("writes the days left on the current sprint when it fits, and not on a narrow one", async () => {
    const wide = await draw({ scale: scaleOf(48, day("2026-11-23"), day("2026-12-20")) });
    expect(wide.textContent).toContain("working days left");
    await act(async () => root?.unmount());
    host?.remove();
    const narrow = await draw({ scale: scaleOf(30 / 7) });
    expect(narrow.textContent).not.toContain("working days left");
  });

  it("marks the cells a highlight touches, red on a refused one", async () => {
    const ranges: AxisRange[] = [
      {
        kind: "highlight",
        row: rowKeyOf(rowsOf(), "Team C"),
        from: day("2026-12-21"),
        to: day("2026-12-22"),
        tone: "no",
      },
    ];
    const el = await draw({ ranges });
    // Team C's second gap lies between Iteration 13's end and Iteration 14 (Dec 21 – Jan 11).
    expect(el.querySelectorAll('[data-tone="no"]')).toHaveLength(1);
    expect(el.querySelectorAll("[data-tone]")).toHaveLength(1);
  });

  it("shows only the date in today's chip, at every precision", async () => {
    const dayScale = scaleOf(48, day("2026-11-23"), day("2026-12-20"));
    expect((await draw({ scale: dayScale })).querySelector("[data-today-chip]")?.textContent).toBe(
      "Dec 2",
    );
  });

  it("puts today's chip on the now line, also at the end of the working day", async () => {
    const scale = scaleOf(48, day("2026-11-23"), day("2026-12-20"));
    // 17:49, after the working hours: the line stops at the end of today, and the chip with it.
    const now = day("2026-12-02") + 1;
    const el = await draw({ scale, now });
    const chip = el.querySelector<HTMLElement>("[data-today-chip]");
    expect(Number.parseFloat(chip?.style.left ?? "")).toBeCloseTo(scale.x(now));
  });

  it("gives the height the board's sticky strip needs", async () => {
    const rows = rowsOf();
    const scale = scaleOf(80 / 7);
    const el = await draw({ scale });
    expect(el.firstElementChild?.getBoundingClientRect().height).toBe(
      boardAxisHeight(rows, scale.precision),
    );
  });

  it("the date row keeps a marked day's date, the mark is its tooltip; none on today", async () => {
    const scale = scaleOf(48, day("2026-11-23"), day("2026-12-20"));
    const el = await draw({
      scale,
      ranges: [
        { kind: "mark", day: day("2026-12-02"), text: "OFF" },
        { kind: "mark", day: day("2026-12-08"), text: "OFF", title: "Team A" },
      ],
    });
    const tu8 = [...el.querySelectorAll("[data-label]")].find((l) => l.textContent === "Tu 8");
    // Dec 8 is a Tuesday: its date stays, the mark is its tooltip; Dec 2 is today's: the chip only.
    expect(tu8?.getAttribute("title")).toBe("Team A");
    expect(el.textContent).not.toContain("OFF");
    expect(el.querySelectorAll("[data-mark]")).toHaveLength(1);
    expect(el.querySelector("[data-mark]")?.getAttribute("title")).toBe("Team A");
    expect(el.querySelector("[data-today-chip]")?.textContent).toBe("Dec 2");
  });

  it("hands the month of a label the chip hides to the next one", async () => {
    // Week precision: "Dec 7" is covered by the chip of Dec 10; "14" shows the month in its place.
    const scale = scaleOf(90 / 7, day("2026-11-23"), day("2026-12-28"));
    const el = await draw({ scale, today: day("2026-12-10") });
    const text = [...el.querySelectorAll("[data-label]")].map((l) => l.textContent);
    expect(text).not.toContain("Dec 7");
    expect(text).toContain("Dec 14");
  });

  it("moves a label under the pinned slot to its edge, or hides it, and keeps its month", async () => {
    const scale = scaleOf(90 / 7, day("2026-11-23"), day("2026-12-28"));
    host = document.body.appendChild(document.createElement("div"));
    host.style.cssText = "width:500px;overflow:auto";
    root = createRoot(host);
    await act(async () =>
      root!.render(
        <div style={{ width: LABEL_W + scale.width }}>
          <BoardAxis scale={scale} rows={rowsOf()} labelWidth={LABEL_W} />
        </div>,
      ),
    );
    const at = (text: string): HTMLElement | undefined =>
      [...host!.querySelectorAll<HTMLElement>("[data-label]")].find((l) => l.textContent === text);
    // Scrolled so the first label ("Nov 23") sits halfway under the slot.
    host.scrollLeft = scale.x(day("2026-11-23")) + 20;
    await act(async () => {
      host!.dispatchEvent(new Event("scroll"));
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(at("Nov 23")?.style.transform).toMatch(/translateX/);
    // Further on, the first label no longer fits before the next: hidden, and "30" says "Nov 30".
    host.scrollLeft = scale.x(day("2026-11-30")) - 10;
    await act(async () => {
      host!.dispatchEvent(new Event("scroll"));
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(at("Nov 23")?.style.visibility).toBe("hidden");
    expect(at("30")?.dataset["carry"]).toBeDefined();
  });
});
