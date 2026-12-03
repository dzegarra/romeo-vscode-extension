// The confetti of a card that finished less than `confettiMinutes` ago (022 FR-017): a layer behind the
// content of WorkCard, clipped to the card, where a few pieces fall slowly in a loop (still with
// reduced motion). Ported from the old project's CardConfetti.tsx.
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  CARD_CONFETTI_TICK_MS,
  confettiOpacity,
  confettiPieces,
} from "../../../core/cards/confetti.ts";
import { useConfettiMinutes } from "./confettiMinutes.ts";
import s from "./CardConfetti.module.css";

const COLOURS = [s.c0, s.c1, s.c2, s.c3, s.c4, s.c5];

/**
 * The opacity of the confetti of a card finished at `finishedAt` (ISO), or undefined: none (no date, off,
 * or the time is over). The time is read again every tick while it runs, so it ends without a new model.
 */
export function useConfettiOpacity(finishedAt: string | undefined): number | undefined {
  const minutes = useConfettiMinutes();
  const [now, setNow] = useState(() => Date.now());
  const at = finishedAt === undefined ? Number.NaN : Date.parse(finishedAt);
  const opacity = confettiOpacity(at, now, minutes);
  const running = opacity !== undefined;
  useEffect(() => {
    if (!running) return undefined;
    // A model that arrives later has a newer clock than the last tick.
    setNow(Date.now());
    const timer = setInterval(() => {
      setNow(Date.now());
    }, CARD_CONFETTI_TICK_MS);
    return () => {
      clearInterval(timer);
    };
  }, [running]);
  return opacity;
}

/** The layer itself: pieces placed through CSS variables (the style prop, allowed by the CSP). */
export function CardConfetti({ seed, opacity }: { seed: string; opacity: number }) {
  const pieces = useMemo(() => confettiPieces(seed), [seed]);
  return (
    <span className={s.layer} style={{ opacity }} aria-hidden="true" data-confetti="">
      {pieces.map((piece, index) => (
        <span
          // The pieces never change order: the index is their identity.
          key={index}
          className={s.fall}
          style={
            {
              "--x": `${String(piece.left)}%`,
              "--rest": `${String(piece.rest)}%`,
              "--drift": `${String(piece.drift)}px`,
              "--fall": `${String(piece.fall)}s`,
              "--delay": `${String(piece.delay)}s`,
            } as CSSProperties
          }
        >
          <span
            className={`${s.piece} ${piece.dot ? s.dot : ""} ${COLOURS[piece.colour] ?? ""}`}
            style={
              {
                "--turn": `${String(piece.turn)}deg`,
                "--spin": `${String(piece.spin)}s`,
              } as CSSProperties
            }
          />
        </span>
      ))}
    </span>
  );
}
