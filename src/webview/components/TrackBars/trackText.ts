import {
  STATION_NAMES,
  stationTitle,
  type Station,
  type StationId,
} from "../../../core/track/stations.ts";

/** The full names of the stations, as TrackBars names them (one list with the core rules). */
export const FULL_NAMES: Record<StationId, string> = STATION_NAMES;

/** The short names of the card strip: six full names do not fit 260 px. */
export const SHORT_NAMES: Record<StationId, string> = {
  branch: "Branch",
  pullRequest: "PR",
  ci: "CI",
  review: "Review",
  readyToMerge: "Ready",
  merged: "Merged",
};

/** "CI: running"; with `notKnown`: "CI: not known". */
export function stationText(station: Station, notKnown?: boolean): string {
  return notKnown ? `${FULL_NAMES[station.id]}: not known` : stationTitle(station);
}

/** The tooltip of a segment: its text, then when it was reached ("Mon 3 Dec 14:30"), when the station has a date. */
export function segmentTitle(station: Station, notKnown?: boolean): string {
  const text = stationText(station, notKnown);
  return station.date && !notKnown ? `${text}\n${station.date}` : text;
}
