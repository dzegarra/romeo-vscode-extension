import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LoadMeter, formatLoad, type LoadMeterModel, type LoadMeterProps } from "./LoadMeter.tsx";

const html = (model: LoadMeterModel, size?: LoadMeterProps["size"]): string =>
  renderToStaticMarkup(<LoadMeter model={model} {...(size ? { size } : {})} />);
const attr = (out: string, name: string): string =>
  new RegExp(`${name}="([^"]*)"`).exec(out)?.[1] ?? "";
const part = (out: string, cls: string): string =>
  new RegExp(`<span class="[^"]*${cls}[^"]*" style="([^"]*)"`).exec(out)?.[1] ?? "";

describe("LoadMeter", () => {
  it("past sprint: the work is the capacity, never over, only the total", () => {
    const out = html({ planned: 9, done: 4, inProgress: 2, capacity: 0, past: true });
    expect(out).toContain(">13d<");
    expect(out).not.toContain("13/");
    expect(attr(out, "class")).not.toContain("over");
    expect(attr(out, "title")).toBe("4d done, 2d in progress, 7d not started: past sprint");
    expect(html({ planned: 2, capacity: 0, unit: "h", past: true })).toContain(">2h<");
  });

  it("a card target (capacityKey) has no title of its own, keeps its label, and carries the hover keys", () => {
    const out = html({ planned: 6, capacity: 8, capacityKey: "ana|UI|Sprint 1" });
    expect(attr(out, "data-tip")).toBe("capacity");
    expect(attr(out, "data-key")).toBe("ana|UI|Sprint 1");
    expect(out).not.toContain("title=");
    expect(out).toContain("aria-label=");
  });

  it("writes planned and available days and explains them", () => {
    const out = html({ planned: 6, capacity: 8 });
    expect(out).toContain("6/8d");
    expect(attr(out, "title")).toBe("6d not started, of 8d available");
    expect(attr(out, "aria-valuenow")).toBe("6");
    expect(attr(out, "class")).not.toContain("over");
  });

  it("turns red when over capacity and says by how much", () => {
    const out = html({ planned: 9.5, capacity: 8 });
    expect(attr(out, "class")).toContain("over");
    expect(attr(out, "title")).toContain("1.5d over");
  });

  it("paints the count by tone, red over wins, and never colours the bar", () => {
    expect(attr(html({ planned: 2, capacity: 10, tone: "fits" }), "class")).toContain("toneFits");
    expect(attr(html({ planned: 8, capacity: 8, tone: "full" }), "class")).toContain("toneFull");
    const over = attr(html({ planned: 6, done: 3, capacity: 8, tone: "fits" }), "class");
    expect(over).toContain("over");
    expect(over).not.toContain("toneFits");
    expect(attr(html({ planned: 2, capacity: 10 }), "class")).not.toContain("tone");
  });

  it("ignores tone for past, estimated, guide, no room and no capacity", () => {
    for (const m of [
      { planned: 2, capacity: 10, estimated: true },
      { planned: 2, capacity: 10, neverOver: true },
      { planned: 2, capacity: 10, noRoom: true },
      { planned: 0, capacity: 0 },
      { planned: 2, capacity: 0, past: true },
    ])
      expect(attr(html({ ...m, tone: "fits" }), "class")).not.toContain("toneFits");
    expect(attr(html({ planned: 0, capacity: 10, tone: "fits" }), "class")).toContain("toneFits");
  });

  it("fades when nothing is planned and flags an estimate", () => {
    const out = html({ planned: 0, capacity: 10, estimated: true });
    expect(attr(out, "class")).toContain("empty");
    expect(attr(out, "class")).toContain("estimated");
    expect(attr(out, "title")).toContain("Days off are not known");
  });

  it("takes any load with no capacity as full", () => {
    expect(attr(html({ planned: 3, capacity: 0 }), "class")).toContain("over");
  });

  it("draws done days in green before the open ones and counts both in the number", () => {
    const out = html({ planned: 2, done: 6, capacity: 10 });
    expect(out).toContain("8/10d");
    expect(attr(out, "title")).toBe("6d done, 2d not started, of 10d available");
    expect(part(out, "done")).toBe("width:60%");
    expect(part(out, "fill")).toBe("left:60%;width:20%");
  });

  it("shares the whole bar past capacity; the total, done included, is over", () => {
    const out = html({ planned: 4, done: 8, capacity: 10 });
    expect(out).toContain("12/10d");
    expect(attr(out, "class")).toContain("over");
    expect(attr(out, "title")).toContain("2d over");
    expect(part(out, "done")).toBe("width:67%");
  });

  it("draws the work in progress between done and not started", () => {
    const out = html({ planned: 5, done: 2, inProgress: 3, capacity: 10 });
    expect(attr(out, "title")).toBe("2d done, 3d in progress, 2d not started, of 10d available");
    expect(part(out, "progress")).toBe("left:20%;width:30%");
    expect(part(out, "fill")).toBe("left:50%;width:20%");
  });

  it("scales to the whole sprint and hatches the days off after the days available", () => {
    const out = html({ planned: 0, done: 2, capacity: 2, sprintCapacity: 10 });
    expect(part(out, "done")).toBe("width:20%");
    expect(part(out, "away")).toBe("left:20%;width:80%");
    expect(html({ planned: 2, capacity: 2 })).not.toContain("away");
  });

  it("shows the emoji only with days off, and the numbers say which ones", () => {
    expect(html({ planned: 4, capacity: 8 })).not.toContain('role="img"');
    const text = "Days off: Thu Nov 12 – Fri Nov 13 (2 days)";
    const out = html({ planned: 4, capacity: 8, daysOff: text });
    expect(out).toContain(`aria-label="${text}"`);
    expect(out).toContain(`title="${text}"`);
  });

  it("has a thin bar by default and a thick one on request", () => {
    expect(attr(html({ planned: 1, capacity: 2 }), "class")).toContain("thin");
    expect(attr(html({ planned: 1, capacity: 2 }, "thick"), "class")).toContain("thick");
  });

  it("shows only the days below 112 px, the days off in its tooltip", () => {
    const out = html({ planned: 10, capacity: 8, width: 72, daysOff: "Off on Jan 2" });
    expect(out).toContain("10/8d");
    expect(attr(out, "class")).toContain("compact");
    expect(out).not.toContain('role="img"');
    expect(out).not.toContain("track");
    expect(attr(out, "title")).toContain("Off on Jan 2");
  });

  it("formats days with one decimal", () => {
    expect(formatLoad(6.04, 8)).toBe("6/8d");
    expect(formatLoad(1.25, 10)).toBe("1.3/10d");
  });
});
