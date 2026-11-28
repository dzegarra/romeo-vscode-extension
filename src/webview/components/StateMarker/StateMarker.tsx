import { cx } from "../cx.ts";
import { type Category, type StateInfo, isUnknown } from "../types.ts";
import s from "./StateMarker.module.css";

/** The status ring's shape for a category: dashed, half, most, check, cross, dotted with "?". */
export function RingSvg({ category }: { category: Category }) {
  const c = {
    cx: 8,
    cy: 8,
    r: 6.25,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
  };
  if (category === "Proposed")
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <circle {...c} strokeDasharray="2.2 2.1" />
      </svg>
    );
  if (category === "InProgress" || category === "Resolved") {
    const a = 2 * Math.PI * (category === "InProgress" ? 0.5 : 0.8);
    const x = (8 + 3.6 * Math.sin(a)).toFixed(2);
    const y = (8 - 3.6 * Math.cos(a)).toFixed(2);
    const large = category === "Resolved" ? 1 : 0;
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <circle {...c} />
        <path d={`M8 8 L8 4.4 A3.6 3.6 0 ${large} 1 ${x} ${y} Z`} fill="currentColor" />
      </svg>
    );
  }
  if (category === "Completed" || category === "Removed")
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="7" fill="currentColor" />
        <path
          d={category === "Completed" ? "m5 8.2 2 2 4-4.2" : "m5.6 5.6 4.8 4.8m0-4.8-4.8 4.8"}
          fill="none"
          stroke="var(--raised)"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle {...c} strokeDasharray="0.1 2.6" strokeLinecap="round" />
      <path
        d="M6.6 6.4a1.5 1.5 0 1 1 2.1 1.4c-.5.2-.7.6-.7 1v.3M8 11h.01"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

export interface StateMarkerProps {
  state: StateInfo;
  /** Only the ring, with the state name as its tooltip and accessible name. */
  ringOnly?: boolean;
  size?: "sm" | "md";
}

export function StateMarker({ state, ringOnly, size = "md" }: StateMarkerProps) {
  const unknown = isUnknown(state);
  const ring = (
    <span
      className={cx(s.ring, s[size], unknown && s.unknownRing)}
      style={unknown ? undefined : { ["--state" as string]: state.color }}
      title={unknown ? `${state.name}: no longer in the process` : state.name}
      role="img"
      aria-label={state.name}
    >
      <RingSvg category={unknown ? "Unknown" : state.category} />
    </span>
  );
  if (ringOnly) return ring;
  return (
    <span className={cx(s.root, unknown && s.unknown)}>
      {ring}
      <span>{state.name}</span>
    </span>
  );
}
