/**
 * The confetti a card keeps for the minutes set after a merged PR or a finished work item (022 FR-017): how strong,
 * which pieces
 */

/** `romeo-azdo.cards.confettiMinutes`: how long a card keeps its confetti by default (022 FR-017) */
export const CONFETTI_MINUTES_DEFAULT = 60;

/** The setting from a raw value: minutes from 0 (0 = off); anything else reads as the default */
export function normalizeConfettiMinutes(raw: unknown): number {
  return typeof raw === "number" && Number.isFinite(raw) && raw >= 0
    ? raw
    : CONFETTI_MINUTES_DEFAULT;
}

/** How long a card keeps its confetti, in ms, for the minutes set */
export function confettiMs(minutes: number): number {
  return minutes * 60_000;
}

/** How often the card checks the time: the strength fades slowly, and the confetti ends at most this late */
export const CARD_CONFETTI_TICK_MS = 60_000;

/** The opacity of the layer just after the merge and at the end of the hour */
const STRONGEST = 0.3;
const FAINTEST = 0.12;

/**
 * The opacity of the confetti layer of a card finished at `finishedAt` (ms), seen at `now` (ms): 0.30 just after,
 * fading linearly to 0.12 at the end of the minutes set; undefined once they are over, with 0 minutes, or without a date. A finish "in the
 * future" (the clock of the webview is behind) counts as just finished
 */
export function confettiOpacity(
  finishedAt: number,
  now: number,
  minutes: number = CONFETTI_MINUTES_DEFAULT,
): number | undefined {
  const duration = confettiMs(minutes);
  if (Number.isNaN(finishedAt) || !(duration > 0)) {
    return undefined;
  }
  const elapsed = Math.max(0, now - finishedAt);
  if (elapsed >= duration) {
    return undefined;
  }
  const share = elapsed / duration;
  return Math.round((STRONGEST - (STRONGEST - FAINTEST) * share) * 100) / 100;
}

/** The six colours of the confetti (the classes c0…c5 of the stylesheet), like the confetti of the sidebar */
export const CONFETTI_COLOURS = 6;

/** One piece of confetti, in the units the stylesheet uses */
export interface ConfettiPiece {
  /** Horizontal place, % of the card width */
  left: number;
  /** Where it rests when nothing moves (reduced motion), % of the card height */
  rest: number;
  /** Sideways move during the fall, px */
  drift: number;
  /** Starting angle, deg */
  turn: number;
  /** Seconds of one fall */
  fall: number;
  /** Negative delay, s: the loop is already running when the card appears */
  delay: number;
  /** Seconds of one turn */
  spin: number;
  dot: boolean;
  colour: number;
}

const PIECES = 16;
const MODULUS = 2_147_483_647;

/** A seed in 1…MODULUS-1 from the key of a card */
function seedOf(key: string): number {
  let hash = 0;
  for (const char of key) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % MODULUS;
  }
  return hash || 1;
}

/**
 * The pieces of one card: always the same for one card (seeded with its key, Park–Miller), different between cards,
 * spread across the width so no part of the card stays empty
 */
export function confettiPieces(key: string, count = PIECES): ConfettiPiece[] {
  let state = seedOf(key);
  const next = (): number => {
    state = (state * 16_807) % MODULUS;
    return (state - 1) / (MODULUS - 1);
  };
  return Array.from({ length: count }, (_, index) => {
    const fall = 7 + next() * 5;
    return {
      left: Math.round(3 + ((index + next()) / count) * 94),
      rest: Math.round(5 + next() * 80),
      drift: Math.round((next() - 0.5) * 40),
      turn: Math.round(next() * 360),
      fall: Math.round(fall * 10) / 10,
      delay: -Math.round(next() * fall * 10) / 10,
      spin: Math.round((2.5 + next() * 3) * 10) / 10,
      dot: index % 3 === 0,
      colour: index % CONFETTI_COLOURS,
    };
  });
}
