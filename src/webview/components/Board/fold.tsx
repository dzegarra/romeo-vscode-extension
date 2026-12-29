import { motion } from "motion/react-sync";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { TRANSITION } from "../../motion.tsx";
import { Glyph } from "../icons.tsx";
import s from "./board.module.css";

/** A part that folds: the shell draws the chevron and owns the button, the keys and `aria-expanded`. */
export interface Fold {
  open: boolean;
  onToggle: () => void;
}

/** The one fold mark of every board: a chevron that turns down when open. */
export function FoldChevron({ open }: { open: boolean }) {
  return (
    <motion.span
      className={s.chevron}
      aria-hidden="true"
      initial={false}
      animate={{ rotate: open ? 90 : 0 }}
      transition={TRANSITION}
    >
      <Glyph name="chevron-right" size={14} />
    </motion.span>
  );
}

/**
 * The fold button of a part: the chevron and the part's name (and its lead) in one real button.
 * Enter and Space toggle (native), → opens and ← closes. Without `fold`, the content alone.
 */
export function FoldButton({
  fold,
  label,
  children,
}: {
  fold: Fold | undefined;
  /** The button's tooltip: "Click to fold or unfold …". */
  label?: string;
  children: ReactNode;
}) {
  if (!fold) return <span className={s.foldContent}>{children}</span>;
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if ((e.key === "ArrowRight" && !fold.open) || (e.key === "ArrowLeft" && fold.open)) {
      e.preventDefault();
      fold.onToggle();
    }
  };
  return (
    <button /* style-ok: the fold button of a board part */
      type="button"
      className={s.foldButton}
      aria-expanded={fold.open}
      title={label}
      data-fold=""
      onClick={fold.onToggle}
      onKeyDown={onKeyDown}
    >
      <FoldChevron open={fold.open} />
      {children}
    </button>
  );
}

/** A click anywhere on a header row folds it, except on its own buttons and links (the fold button handles its own). */
export function rowClick(fold: Fold | undefined) {
  if (!fold) return undefined;
  return (e: MouseEvent<HTMLElement>) => {
    // A popover drawn elsewhere in the page still sends its clicks here: they are not the row's.
    if (e.target instanceof Node && !e.currentTarget.contains(e.target)) return;
    if (e.target instanceof Element && e.target.closest("button, a, [role=button]")) return;
    fold.onToggle();
  };
}
