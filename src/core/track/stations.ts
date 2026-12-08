// The stations of the track and what they say in words (018 FR-004). Ported from the old project's
// shared/trackStations.ts and the pure parts of rules/track.ts (current station, strip). Shared by
// the sidebar card, the Details panel and the timeline. Pure: no "vscode" import.

export type StationId = "branch" | "pullRequest" | "ci" | "review" | "readyToMerge" | "merged";

/** passed; in flight (someone else's or a machine's move); the user's move; needs attention (amber
 * like the user's move, on anyone's PR: an expired CI run waits to be queued again); broken (never
 * produced until 023); not reached. */
export type StationState =
  | "passed"
  | "inFlight"
  | "yourMove"
  | "attention"
  | "broken"
  | "notReached";

export interface Station {
  id: StationId;
  state: StationState;
  /** The main fact ("draft", "failed", "removed", a branch name); absent when there is nothing to say. */
  lead?: string;
  /** The lead is a branch name: drawn in mono. */
  leadIsBranch?: boolean;
  /** The rest ("User 2's move"); only with a lead, except that someone else's move alone is the lead. */
  detail?: string;
  /** When the station was reached, "Mon 3 Dec 14:30", from a moment already held; absent: no date. */
  date?: string;
}

/** "failed, User 2's move": the lead and the detail as one line (titles, captions); "" when none. */
export const stationNote = (station: Pick<Station, "lead" | "detail">): string =>
  [station.lead, station.detail].filter(Boolean).join(", ");

export const STATIONS: readonly StationId[] = [
  "branch",
  "pullRequest",
  "ci",
  "review",
  "readyToMerge",
  "merged",
];

export const STATION_NAMES: Record<StationId, string> = {
  branch: "Branch",
  pullRequest: "Pull request",
  ci: "CI",
  review: "Review",
  readyToMerge: "Ready to be merged",
  merged: "Merged",
};

const STATE_WORDS: Record<StationState, string> = {
  passed: "passed",
  inFlight: "in progress",
  yourMove: "your move",
  attention: "needs attention",
  broken: "breaks a team rule",
  notReached: "not reached",
};

/** Said only when the station has no note: an in-flight or attention one is its note alone. */
const NOTE_ALONE = new Set<StationState>(["inFlight", "attention"]);

/** "passed", "in progress", "your move", "needs attention", "breaks a team rule", "not reached" */
export const stationStateLabel = (state: StationState): string => STATE_WORDS[state];

/** "CI: running", "CI: expired", "CI: your move, failed", "Branch: passed" */
export function stationTitle(station: Station): string {
  const note = stationNote(station);
  const words =
    NOTE_ALONE.has(station.state) && note
      ? note
      : `${STATE_WORDS[station.state]}${note ? `, ${note}` : ""}`;
  return `${STATION_NAMES[station.id]}: ${words}`;
}

/** The station to point at: the first that is the user's move or broken, else the first not passed;
 * none (Merged) when every one passed. */
export function currentStation(stations: readonly Station[]): Station | undefined {
  return (
    stations.find(
      (s) => s.state === "yourMove" || s.state === "attention" || s.state === "broken",
    ) ?? stations.find((s) => s.state !== "passed")
  );
}

/**
 * The stations as the cards draw them (MiniTrack): p passed, the station to look at as n (your move),
 * a (needs attention), b (broken) or c (in flight), x for the ones ahead (and for a current station
 * not reached).
 */
export function trackStrip(stations: readonly Station[]): string {
  const current = currentStation(stations);
  return stations
    .map((s) => {
      if (s !== current) return s.state === "passed" ? "p" : "x";
      if (s.state === "yourMove") return "n";
      if (s.state === "attention") return "a";
      if (s.state === "broken") return "b";
      return s.state === "inFlight" ? "c" : "x";
    })
    .join("");
}
