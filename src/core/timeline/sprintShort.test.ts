import { describe, expect, it } from "vitest";
import { sprintShort, sprintLine, sprintRange, sprintStatus } from "./sprintShort";

describe("sprintShort", () => {
  it.each([
    ["Sprint 12", "S12"],
    ["Iteration 3", "I3"],
    ["Release 2.1 S4", "S4"],
    ["Project\\Team\\Sprint 12", "S12"],
    ["Project/Sprint 7", "S7"],
    ["S4", "S4"],
    ["Hardening", "Har"],
    ["Hardening Phase", "Har"],
    ["QA", "QA"],
    ["Release 2.1", "R2.1"],
    ["sprint 5", "S5"],
    ["", ""],
  ])("%s is %s", (name, out) => expect(sprintShort(name)).toBe(out));
});

describe("sprintStatus", () => {
  const now = new Date(2026, 10, 28);
  it("is current by team, by time frame or by dates", () => {
    expect(sprintStatus({}, now, true)).toBe("current");
    expect(sprintStatus({ timeFrame: "current" }, now)).toBe("current");
    expect(sprintStatus({ start: "2026-11-23", finish: "2026-12-04" }, now)).toBe("current");
  });
  it("is finished, future or without dates", () => {
    expect(sprintStatus({ start: "2026-11-02", finish: "2026-11-13" }, now)).toBe("finished");
    expect(sprintStatus({ start: "2026-12-07", finish: "2026-12-18" }, now)).toBe("future");
    expect(sprintStatus({ timeFrame: "past" }, now)).toBe("finished");
    expect(sprintStatus({}, now)).toBe("nodates");
  });
});

describe("sprintRange, sprintLine", () => {
  it("writes the range and the status", () => {
    expect(sprintRange("2026-11-23", "2026-12-04")).toBe("23 Nov – 4 Dec 2026");
    expect(sprintRange("2026-12-28", "2027-01-08")).toBe("28 Dec 2026 – 8 Jan 2027");
    expect(sprintLine({ start: "2026-11-23", finish: "2026-12-04", status: "current" })).toBe(
      "23 Nov – 4 Dec 2026 · current",
    );
    expect(sprintLine({ status: "nodates" })).toBe("no dates");
    expect(sprintLine({ status: "future" })).toBe("not started");
  });
});
