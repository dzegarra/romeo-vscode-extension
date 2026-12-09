import {
  MotionConfig,
  MotionGlobalConfig,
  type Transition,
  type Variants,
} from "motion/react-sync";
import type { ReactNode } from "react";

// The motion of every view (Motion, `motion/react-sync`, 004/FR-021): shared timings and presets, and
// the root each page is wrapped in. With reduced motion (the OS setting) Motion keeps only
// opacity and colour changes. Motion writes its styles through element.style, which the strict
// CSP of the webviews allows.

/** Durations in seconds (Motion's unit): a hover or a popover, a fold or a list, a card moving. */
export const DURATION = { fast: 0.15, medium: 0.2, slow: 0.28 } as const;

/** Quick start, soft landing: the ease of the design system (`cubic-bezier(.2,.8,.2,1)`). */
export const EASE = [0.2, 0.8, 0.2, 1] as const;

/** The spring of the sliding tab underline (the old sidebar's tabs). */
export const SPRING: Transition = { type: "spring", stiffness: 500, damping: 40 };

export const TRANSITION: Transition = { duration: DURATION.medium, ease: EASE };

/** A fold that opens to its natural height and closes to nothing (inside `AnimatePresence`). */
export const FOLD = {
  initial: { height: 0, opacity: 0 },
  animate: { height: "auto", opacity: 1 },
  exit: { height: 0, opacity: 0 },
  transition: TRANSITION,
} as const;

/** The tree lines (trunk from the parent chevron) and the chevron turn: one timing, ~180 ms. */
export const TREE_DRAW: Transition = { duration: 0.18, ease: EASE };

/** Child rows open one after the other, 35 ms apart; the stagger stops growing after 5 rows. */
export const CHILD_STAGGER = 0.035;
const CHILD_STAGGER_ROWS = 4;
/** The trunk leads: the first elbow starts this long after the open begins. */
const CHILD_LEAD = 0.03;
const ELBOW = 0.08;
const ROW_IN = 0.14;
/** The bars and marks fade this long behind the label. */
const LANE_LAG = 0.04;
/** Closing is plain and quick: every row fades together, no stagger. */
const ROW_OUT = 0.12;
/** Reduced motion: no stagger, no draw, just a short fade. */
const REDUCED = 0.1;

/** What each child element needs to time itself: its row index, the end opacity, reduced motion. */
export interface ChildMotion {
  index: number;
  reduce: boolean;
}
const start = (c: ChildMotion) =>
  c.reduce ? 0 : CHILD_LEAD + Math.min(c.index, CHILD_STAGGER_ROWS) * CHILD_STAGGER;
const out = (c: ChildMotion): Transition => ({
  duration: c.reduce ? REDUCED : ROW_OUT,
  ease: EASE,
});

/** The wrapper of a row group: only its height animates (rows below slide). Use with initial="enter" animate="open" exit="exit" and custom=reduce. */
export const CHILD_GROUP: Variants = {
  enter: { height: 0 },
  open: (reduce: boolean) => ({
    height: "auto",
    transition: reduce ? { duration: REDUCED } : TRANSITION,
  }),
  exit: (reduce: boolean) => ({
    height: 0,
    transition: { duration: reduce ? REDUCED : 0.15, ease: EASE },
  }),
};
/** A child's label text: after its elbow, fades in and settles from 5 px above. Never moves the sticky cell. */
export const CHILD_ENTER: Variants = {
  enter: { opacity: 0, y: -5 },
  open: (c: ChildMotion) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: c.reduce ? REDUCED : ROW_IN,
      ease: EASE,
      delay: start(c) + (c.reduce ? 0 : ELBOW * 0.6),
    },
  }),
  exit: (c: ChildMotion) => ({ opacity: 0, transition: out(c) }),
};
/**
 * A fold row ("Fold opens" on the board): each row from opacity 0 and 5 px higher, settling with
 * the stagger, so mid-way later rows are fainter and higher. Reduced motion: opacity only.
 */
export const FOLD_ROW: Variants = {
  enter: (c: ChildMotion) => ({ opacity: 0, y: c.reduce ? 0 : -5 }),
  open: (c: ChildMotion) => ({
    opacity: 1,
    y: 0,
    transition: { duration: c.reduce ? REDUCED : ROW_IN, ease: EASE, delay: start(c) },
  }),
  exit: (c: ChildMotion) => ({ opacity: 0, transition: out(c) }),
};
/** A child's bars and marks: fade only, a beat behind the label. */
export const CHILD_LANE: Variants = {
  enter: { opacity: 0 },
  open: (c: ChildMotion) => ({
    opacity: 1,
    transition: {
      duration: c.reduce ? REDUCED : ROW_IN,
      ease: EASE,
      delay: start(c) + (c.reduce ? 0 : ELBOW * 0.6 + LANE_LAG),
    },
  }),
  exit: (c: ChildMotion) => ({ opacity: 0, transition: out(c) }),
};
/** A child's elbow extends rightward from the trunk (transform-origin left). */
export const CHILD_ELBOW: Variants = {
  enter: { scaleX: 0, opacity: 0 },
  open: (c: ChildMotion) => ({
    scaleX: 1,
    opacity: 1,
    transition: {
      duration: c.reduce ? REDUCED : ELBOW,
      ease: EASE,
      delay: start(c),
    },
  }),
  exit: (c: ChildMotion) => ({ opacity: 0, transition: out(c) }),
};
/** The stem down to the next sibling: appears with its elbow. */
export const CHILD_STEM: Variants = {
  enter: { opacity: 0 },
  open: (c: ChildMotion) => ({
    opacity: 1,
    transition: { duration: c.reduce ? REDUCED : ELBOW, delay: start(c) },
  }),
  exit: (c: ChildMotion) => ({ opacity: 0, transition: out(c) }),
};
/** The parent's trunk grows down from the chevron and retracts up into it (origin top). */
export const TRUNK = {
  initial: { scaleY: 0 },
  animate: { scaleY: 1 },
  exit: { scaleY: 0 },
  transition: TREE_DRAW,
} as const;

/** An item entering or leaving a list: fades, 4 px from above (in), 8 px to the right (out). */
export const ITEM = {
  initial: { opacity: 0, y: -4 },
  animate: { opacity: 1, y: 0, x: 0 },
  exit: { opacity: 0, x: 8, transition: { duration: 0.18, ease: EASE } },
  transition: TRANSITION,
} as const;

/** Tests and screenshots never catch a frame in the middle of an animation. */
export function skipMotion(): void {
  MotionGlobalConfig.skipAnimations = true;
}

/** The root of a page: the default transition, and reduced motion as the user asks for it. */
export function MotionRoot({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={TRANSITION}>
      {children}
    </MotionConfig>
  );
}

/**
 * The fold of a card's tasks ("Fold closes" on the board): opens as `FOLD`; closes with the rows
 * fading first (together, `ROW_OUT`), then the height going to nothing. Reduced motion: a short fade.
 */
export const CARD_FOLD = {
  ...FOLD,
  exit: {
    height: 0,
    opacity: 0,
    transition: {
      opacity: { duration: ROW_OUT, ease: EASE },
      height: { duration: DURATION.fast, ease: EASE, delay: ROW_OUT },
    },
  },
} as const;
export const CARD_FOLD_REDUCED = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: REDUCED, ease: EASE },
} as const;
/** A fold that changes at once under reduced motion: no fade (the filter panel's chip lists). */
export const CARD_FOLD_INSTANT = {
  initial: { opacity: 1 },
  animate: { opacity: 1 },
  exit: { opacity: 0, transition: { duration: 0 } },
  transition: { duration: 0 },
} as const;
