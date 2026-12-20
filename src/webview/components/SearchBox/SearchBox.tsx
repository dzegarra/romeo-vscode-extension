import { AnimatePresence, motion, useReducedMotion } from "motion/react-sync";
import { useEffect, useId, useState } from "react";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import s from "./SearchBox.module.css";

export interface SearchBoxProps {
  value: string;
  /**
   * Examples of what to type, shown in turn while the box is empty ("#41", a title, a branch),
   * every 3 s. One example, or reduced motion: the first one, still. None: no hint.
   */
  placeholders?: string[];
  /** The search left no card: says so under the box. */
  noMatch?: boolean;
  focused?: boolean;
  onChange?: (text: string) => void;
}

const ROTATE_MS = 3000;

/** Cycles through `count` hints while `on`, paused while the page is hidden. */
function useRotation(count: number, on: boolean): number {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!on || count < 2) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      clearInterval(timer);
      timer = setInterval(() => setIndex((i) => (i + 1) % count), ROTATE_MS);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") start();
      else clearInterval(timer);
    };
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [count, on]);
  return count ? index % count : 0;
}

/**
 * The Work tab's search (010 story 4): id, title or linked branch name, case-insensitive. While
 * empty, its placeholder rotates through hints (after Aceternity's "Placeholders And Vanish
 * Input", without the vanish: this search filters as it is typed and has no submit).
 */
export function SearchBox({
  value,
  placeholders = [],
  noMatch,
  focused,
  onChange,
}: SearchBoxProps) {
  const note = useId();
  const reduce = useReducedMotion() ?? false;
  const hints = placeholders;
  const index = useRotation(hints.length, !value && !reduce);
  return (
    <div className={s.root}>
      <label className={cx(s.box, focused && s.focused)}>
        <Glyph name="search" size={14} className={s.icon} />
        <span className={s.field}>
          <input /* style-ok: the animated hint cannot sit on SearchField (its placeholder is static) */
            className={s.input}
            type="search"
            value={value}
            aria-label="Search work items by id, title or branch"
            aria-describedby={noMatch ? note : undefined}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => onChange?.(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && value) {
                e.stopPropagation();
                onChange?.("");
              }
            }}
          />
          {/* Decorative: the field's name says what it searches. */}
          <span className={s.hints} aria-hidden="true">
            <AnimatePresence presenceAffectsLayout={false} mode="wait" initial={false}>
              {value || hints.length === 0 ? null : (
                <motion.span
                  key={index}
                  className={s.hint}
                  initial={{ y: 5, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -8, opacity: 0 }}
                  transition={{ duration: 0.25, ease: "linear" }}
                >
                  {hints[index]}
                </motion.span>
              )}
            </AnimatePresence>
          </span>
        </span>
        {value ? (
          <Button
            variant="icon"
            compact
            icon="x"
            label="Clear the search"
            onClick={() => onChange?.("")}
          />
        ) : null}
      </label>
      {noMatch ? (
        <p id={note} className={s.noMatch} role="status">
          No card matches “{value.trim()}”.
        </p>
      ) : null}
    </div>
  );
}
