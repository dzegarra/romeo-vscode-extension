import type { Pin } from "../../../core/planner/suggestions/pins.ts";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import s from "./SuggestionPins.module.css";

export interface SuggestionPinsProps {
  pins: readonly Pin[];
  /** The pixels on screen (with a margin): only the pins inside are drawn. All when left out. */
  clip?: { x0: number; x1: number; y0: number; y1: number };
  onSelect?: (key: string) => void;
  /** A light bulb: list only those. */
  onBulb?: (keys: string[]) => void;
}

export type { Pin };

/** The pins of the open Suggestions: a number, or a light bulb with a count. A child of the board's positioned box. */
export function SuggestionPins({ pins, clip, onSelect, onBulb }: SuggestionPinsProps) {
  const shown = clip
    ? pins.filter(
        (pin) => pin.x >= clip.x0 && pin.x <= clip.x1 && pin.y >= clip.y0 && pin.y <= clip.y1,
      )
    : pins;
  return shown.map((pin) =>
    pin.kind === "number" ? (
      <span
        key={pin.key}
        className={cx(s.pin, pin.selected && s.on)}
        style={{ left: pin.x, top: pin.y }}
      >
        <Button
          variant="raw"
          label={pin.title}
          pressed={pin.selected}
          data-pin={pin.key}
          data-nopan=""
          onClick={() => onSelect?.(pin.key)}
        >
          {pin.n}
        </Button>
      </span>
    ) : (
      <span
        key={pin.keys.join("|")}
        className={cx(s.pin, s.bulb)}
        style={{ left: pin.x, top: pin.y }}
      >
        <Button
          variant="raw"
          label={pin.title}
          data-pin-bulb={pin.keys.join(" ")}
          data-nopan=""
          onClick={() => onBulb?.(pin.keys)}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M6 13h4M6.5 11h3M8 2a4 4 0 0 0-2.5 7.1c.3.3.5.6.5 1V11h4v-.9c0-.4.2-.7.5-1A4 4 0 0 0 8 2z" />
          </svg>
          {pin.count}
        </Button>
      </span>
    ),
  );
}
