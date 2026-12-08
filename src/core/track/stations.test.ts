import { describe, expect, it } from "vitest";
import {
  currentStation,
  STATIONS,
  stationNote,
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
    expect(STATIONS).toEqual(["branch", "pullRequest", "ci", "review", "readyToMerge", "merged"]);
  });

  it("the words of a state and the title of a station", () => {
    expect(stationStateLabel("yourMove")).toBe("your move");
    expect(stationStateLabel("broken")).toBe("breaks a team rule");
    expect(stationTitle({ id: "ci", state: "inFlight", lead: "running" })).toBe("CI: running");
    expect(stationTitle({ id: "review", state: "inFlight", lead: "waiting for votes" })).toBe(
      "Review: waiting for votes",
    );
    expect(stationTitle({ id: "ci", state: "attention", lead: "expired" })).toBe("CI: expired");
    expect(stationTitle({ id: "ci", state: "inFlight" })).toBe("CI: in progress");
    expect(stationTitle({ id: "ci", state: "yourMove", lead: "failed" })).toBe(
      "CI: your move, failed",
    );
    expect(stationTitle({ id: "branch", state: "passed" })).toBe("Branch: passed");
    expect(
      stationTitle({ id: "ci", state: "inFlight", lead: "failed", detail: "User 2's move" }),
    ).toBe("CI: failed, User 2's move");
  });

  it("the note joins the lead and the detail", () => {
    expect(stationNote({})).toBe("");
    expect(stationNote({ lead: "draft" })).toBe("draft");
    expect(stationNote({ lead: "failed", detail: "User 2's move" })).toBe("failed, User 2's move");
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
