import { useEffect, useState, type ReactNode } from "react";
import { WorkItemCard, type WorkItemCardProps } from "../../src/webview/components/index.ts";
import s from "./MotionDemo.module.css";

export interface MotionDemoProps {
  kind: "stateChange" | "leave" | "arrive";
  /** stateChange: the card before and after the refresh. */
  before?: WorkItemCardProps;
  after?: WorkItemCardProps;
  /** leave and arrive: the card that moves. */
  children?: ReactNode;
}

const PERIOD = 4000;

/**
 * Design harness, not a UI component: replays one refresh every 4 s so the canvas shows the motion
 * rules (004/FR-021). stateChange re-renders the real WorkItemCard with a new state and `changedAt`;
 * leave and arrive animate the list item the way the view's list does.
 */
export function MotionDemo({ kind, before, after, children }: MotionDemoProps) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (kind !== "stateChange") return;
    const t = setInterval(() => setTick((n) => n + 1), PERIOD / 2);
    return () => clearInterval(t);
  }, [kind]);
  if (kind === "stateChange" && before && after) {
    const card = tick % 2 === 1 ? { ...after, changedAt: tick } : { ...before, changedAt: tick };
    return <WorkItemCard {...card} />;
  }
  return <div className={kind === "leave" ? s.leave : s.arrive}>{children}</div>;
}
