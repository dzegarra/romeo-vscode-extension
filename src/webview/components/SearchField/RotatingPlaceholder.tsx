import { MotionGlobalConfig, useReducedMotion } from "motion/react-sync";
import { useEffect, useState } from "react";
import s from "./SearchField.module.css";

/** Per character, typed or erased (baby-ui Typing Text's pace). */
const TYPE_MS = 32;
/** A whole example stays this long. */
const HOLD_MS = 2000;
/** The field stays empty this long before the next one. */
const GAP_MS = 400;

/** Holds the first text, erases it, types the next, and so on while `on`; paused while the page is hidden. */
function useTyping(texts: readonly string[], on: boolean): string {
  const first = texts[0] ?? "";
  const [shown, setShown] = useState(first);
  // By content: the list is often a new array on each render.
  const key = JSON.stringify(texts);
  useEffect(() => {
    const list = JSON.parse(key) as string[];
    setShown(list[0] ?? "");
    if (!on || list.length < 2) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let index = 0;
    let length = list[0]!.length;
    let step: 1 | -1 = -1;
    const tick = () => {
      length += step;
      if (length <= 0 && step < 0) {
        index = (index + 1) % list.length;
        length = 0;
        step = 1;
        setShown("");
        timer = setTimeout(tick, GAP_MS);
        return;
      }
      const text = list[index]!;
      setShown(text.slice(0, length));
      const whole = length >= text.length;
      if (whole) step = -1;
      timer = setTimeout(tick, whole ? HOLD_MS : TYPE_MS);
    };
    const onVisibility = () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") timer = setTimeout(tick, HOLD_MS);
    };
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [key, on]);
  return on ? shown : first;
}

/**
 * Examples of what to type, typed and erased in turn (after Spectrum UI's `useTypewriter`; baby-ui's
 * Typing Text takes one text only). One example, or reduced motion: the first one, still. Decorative.
 */
export function RotatingPlaceholder({ texts }: { texts: readonly string[] }) {
  const reduce = useReducedMotion() ?? false;
  const typing = texts.length > 1 && !reduce && !MotionGlobalConfig.skipAnimations;
  const shown = useTyping(texts, typing);
  if (texts.length === 0) return null;
  return (
    <span className={s.placeholder} aria-hidden="true">
      <span className={s.example}>{shown}</span>
      {typing && <span className={s.caret}>|</span>}
    </span>
  );
}
