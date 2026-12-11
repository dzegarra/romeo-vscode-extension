import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../../tokens.css";
import type { Cadence } from "../../../core/planner/cadences.ts";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import { dayX } from "../../../core/planner/geometry.ts";
import { PlannerAxis } from "./PlannerAxis.tsx";

const day = (iso: string): Day => parseDay(iso) ?? 0;
const START = day("2026-11-30");
const PX = 140;
// Sprint 5 ends on Friday Dec 11; Sprint 6 starts on Monday Dec 14.
const cadence: Cadence = {
  key: "A",
  teams: ["Team A"],
  sprints: [
    { start: START, end: day("2026-12-11"), label: "Sprint 5", members: [] },
    { start: day("2026-12-14"), end: day("2026-12-25"), label: "Sprint 6", members: [] },
  ],
};

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

async function headerWidth(exactEnds: boolean): Promise<number> {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <PlannerAxis
        cadences={[cadence]}
        releaseStart={START}
        releaseEnd={day("2026-12-31")}
        pxPerWeek={PX}
        exactEnds={exactEnds}
      />,
    ),
  );
  const h = host.querySelector<HTMLElement>('[title^="Sprint 5"]');
  return Number.parseFloat(h?.style.width ?? "0");
}

describe("PlannerAxis sprint ends", () => {
  it("ends the header on the sprint's last day with exactEnds", async () => {
    expect(await headerWidth(true)).toBe(dayX(day("2026-12-12"), START, PX));
  });
  it("reaches across the weekend by default", async () => {
    expect(await headerWidth(false)).toBe(dayX(day("2026-12-14"), START, PX));
  });
});
