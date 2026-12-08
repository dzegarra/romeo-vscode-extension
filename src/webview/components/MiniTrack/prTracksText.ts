import { currentStation } from "../../../core/track/stations.ts";
import type { ItemTrack, NextStep, PrTrack } from "../../../core/track/itemTrack.ts";
import { FULL_NAMES, stationText } from "../TrackBars/trackText.ts";

/** The words of the caption: the bold word, what follows it, and the PR number in mono. */
export interface CaptionParts {
  word: string;
  rest: string;
  pr: string;
  tone: "warning" | "flight" | "plain";
}

/** "Fix CI · !123" → Fix CI, " · ", !123; "CI · running · !124"; "Finish". */
export function captionParts(next: NextStep): CaptionParts {
  const tone =
    next.kind === "reopened" || next.yourMove
      ? "warning"
      : next.kind === "inFlight"
        ? "flight"
        : "plain";
  const pr = next.pr === undefined ? "" : `!${next.pr}`;
  if (!pr || !next.text.endsWith(pr)) return { word: next.text, rest: "", pr: "", tone };
  const head = next.text.slice(0, -pr.length);
  const cut = head.indexOf(" · ");
  return cut < 0
    ? { word: head, rest: "", pr, tone }
    : { word: head.slice(0, cut), rest: head.slice(cut), pr, tone };
}

/** The station a PR's row names: the one to look at, else the last. */
export function rowName(pr: PrTrack): string {
  const cur = currentStation(pr.stations) ?? pr.stations.at(-1);
  return cur ? FULL_NAMES[cur.id] : "";
}

/** The tooltip of a row: "!123 · CI: your move, failed" (one line per station is the bars' own). */
export function rowTip(pr: PrTrack): string {
  const cur = currentStation(pr.stations) ?? pr.stations.at(-1);
  return `!${pr.id} · ${cur ? stationText(cur) : ""}`;
}

/** What the caption line says besides the next step: "Not known: links not read". */
export const notKnownText = (track: ItemTrack): string | undefined =>
  track.notKnown ? "links not read" : undefined;
