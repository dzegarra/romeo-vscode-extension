import type { ReactNode } from "react";
import { stationNote, type Station, type StationState } from "../../../core/track/stations.ts";
import s from "./TrackCaption.module.css";
import { FULL_NAMES } from "./trackText.ts";

const TEXT: Record<StationState, string | undefined> = {
  passed: undefined,
  inFlight: s.textInFlight,
  yourMove: s.textYourMove,
  attention: s.textYourMove,
  broken: s.textBroken,
  notReached: undefined,
};

/** The line under the bars: the station to look at, and why. Everything passed: Merged, and when. */
export function TrackCaption({
  current,
  stations,
  notKnown,
}: {
  current: Station | undefined;
  stations: readonly Station[];
  notKnown: string | undefined;
}) {
  let text: ReactNode;
  if (notKnown) text = `Not known: ${notKnown}`;
  else if (!current) {
    const merged = stations.find((st) => st.id === "merged");
    const note = merged ? (merged.date ?? stationNote(merged)) : "";
    text = (
      <>
        <b>{FULL_NAMES.merged}</b>
        {note ? ` · ${note}` : ""}
      </>
    );
  } else if (current.state === "notReached") {
    text = (
      <>
        Next: <b>{FULL_NAMES[current.id]}</b>
        {stationNote(current) ? ` · ${stationNote(current)}` : ""}
      </>
    );
  } else {
    text = (
      <>
        <b className={TEXT[current.state]}>{FULL_NAMES[current.id]}</b>
        {stationNote(current) ? ` · ${stationNote(current)}` : ""}
      </>
    );
  }
  return (
    <p className={s.caption} data-caption="">
      {text}
    </p>
  );
}
