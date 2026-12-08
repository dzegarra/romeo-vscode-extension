import type { PullRequestFact } from "../sidebar/inputs";
import type { Station } from "./stations";

// The date of a station's segment (021 FR-013): only the moments the pull request fact already holds
// (opened, merged), written "Mon 3 Dec 14:30" in the local time. A station with no moment has no date.

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Mon 3 Dec 14:30" for an ISO moment; none when it is absent or not a date. */
export function formatMoment(iso: string | undefined): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The stations with the dates of the pull request's moments: opened on its station, merged on Merged. */
export function withStationDates(stations: Station[], pr: PullRequestFact | undefined): Station[] {
  if (!pr) return stations;
  const dates: Partial<Record<Station["id"], string | undefined>> = {
    pullRequest: formatMoment(pr.createdAt ?? pr.publishedAt),
    merged: pr.status === "completed" ? formatMoment(pr.closedAt) : undefined,
  };
  return stations.map((s) => {
    const date = dates[s.id];
    return date ? { ...s, date } : s;
  });
}
