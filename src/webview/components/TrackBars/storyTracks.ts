// The tracks of the stories of MiniTrack and TrackBars (stories only: not exported from index.ts).
// Generic data: example PR numbers, no real names.
import { STATIONS, type Station, type StationState } from "../../../core/track/stations.ts";

const STATE: Record<string, StationState> = {
  p: "passed",
  c: "inFlight",
  n: "yourMove",
  a: "attention",
  b: "broken",
  x: "notReached",
};

/** Six letters to six stations: p passed, c in flight, n your move, a needs attention, b broken, x not reached. */
export const track = (letters: string, notes: Record<number, string> = {}): Station[] =>
  STATIONS.map((id, i) => {
    const note = notes[i];
    return { id, state: STATE[letters.charAt(i)] ?? "notReached", ...(note ? { lead: note } : {}) };
  });

export const NO_BRANCH = track("xxxxxx");
export const BRANCH_PUSHED = track("pxxxxx", { 1: "branch pushed" });
export const DRAFT_PR = track("pcxxxx", { 1: "draft" });
export const CI_RUNNING = track("ppcxxx", { 2: "running on PR 57" });
export const CI_FAILED_MINE = track("ppnxxx", { 2: "failed on PR 57" });
export const CI_EXPIRED = track("ppacxx", { 2: "expired", 3: "waiting for votes" });
export const IN_REVIEW = track("pppcxx", { 3: "1 of 2 approved" });
export const VOTE_NEEDED = track("pppnxx", { 3: "your vote is needed on PR 64" });
export const MERGED_MY_MOVE = track("pppppn", { 5: "PR merged, tasks left" });
export const DONE = track("pppppp");
export const REMOVED = track("xxxxxx");

/** The stations of a card with the dates of the ones reached (021 FR-013): the tooltip of each segment. */
export const DATED = IN_REVIEW.map((st, i) =>
  st.state === "passed" || st.state === "inFlight"
    ? { ...st, date: `Mon ${i + 1} Dec 1${i}:30` }
    : st,
);
