import { describe, expect, it } from "vitest";
import {
  currentStation,
  STATIONS,
  stationStateLabel,
  stationTitle,
  trackStrip,
  type Station,
  type StationState,
} from "./stations";

const track = (...states: StationState[]): Station[] =>
  STATIONS.map((id, i) => ({ id, state: states[i] ?? "notReached" }));

describe("stations", () => {
  it("six stations in order", () => {
    expect(STATIONS).toEqual(["branch", "pullRequest", "ci", "review", "readyToMerge", "done"]);
  });

  it("the words of a state and the title of a station", () => {
    expect(stationStateLabel("yourMove")).toBe("your move");
    expect(stationStateLabel("broken")).toBe("breaks a team rule");
    expect(stationTitle({ id: "ci", state: "inFlight", note: "running" })).toBe(
      "CI: in flight, running",
    );
    expect(stationTitle({ id: "branch", state: "passed" })).toBe("Branch: passed");
  });

  it("the current station is the first your move or broken, else the first not passed", () => {
    expect(currentStation(track("passed", "inFlight", "yourMove"))?.id).toBe("ci");
    expect(currentStation(track("passed", "broken", "yourMove"))?.id).toBe("pullRequest");
    expect(currentStation(track("passed", "inFlight"))?.id).toBe("pullRequest");
    expect(currentStation(track(...Array<StationState>(6).fill("passed")))).toBeUndefined();
  });

  it("the strip: p passed, n your move, c in flight, b broken, x ahead", () => {
    expect(trackStrip(track("passed", "passed", "yourMove"))).toBe("ppnxxx");
    expect(trackStrip(track("passed", "inFlight"))).toBe("pcxxxx");
    expect(trackStrip(track("passed", "broken"))).toBe("pbxxxx");
    expect(trackStrip(track())).toBe("xxxxxx");
    expect(trackStrip(track(...Array<StationState>(6).fill("passed")))).toBe("pppppp");
  });
});
