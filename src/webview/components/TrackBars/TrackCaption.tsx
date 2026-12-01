import type { ReactNode } from "react";
import { stationNote, type Station, type StationState } from "../../../core/track/stations.ts";
import s from "./TrackCaption.module.css";
import { FULL_NAMES } from "./trackText.ts";

const TEXT: Record<StationState, string | undefined> = {
  passed: undefined,
  inFlight: s.textInFlight,
  yourMove: s.textYourMove,
  broken: s.textBroken,
  notReached: undefined,
};

/** The line under the strip: the station to look at, and why. */
export function TrackCaption({
  current,
  stations,
  more,
  notKnown,
  removed,
}: {
  current: Station | undefined;
  stations: readonly Station[];
  more: string | undefined;
  notKnown: string | undefined;
  removed: boolean | undefined;
}) {
  let text: ReactNode;
  if (notKnown) text = `Not known: ${notKnown}`;
  else if (removed)
    text = (
      <>
        <b>Done</b> · removed
      </>
    );
  else if (!current) {
    // Everything passed: Done, with what the last station says ("PR merged, every task done").
    const done = stations.find((st) => st.id === "done");
    const note = done ? stationNote(done) : "";
    text = (
      <>
        <b>Done</b>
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
      {more ? (
        <>
          {" "}
          <span className={s.more}>{more}</span>
        </>
      ) : null}
    </p>
  );
}
