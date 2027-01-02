// The pins of the Suggestions on the board (043/FR-012): a number on the card of the first target, rolled up when
// that card is hidden. Pure.
import type { Suggestion } from "./types";

/** Where a target id is drawn: its own card (`real`), or the closed card, folded group or "+N more" holding it. */
export interface PinSpot {
  x: number;
  y: number;
  w: number;
  real: boolean;
  /** The same for the same holder: the suggestions inside one holder roll up together. */
  holder: string;
}

export type Pin =
  | {
      kind: "number";
      n: number;
      key: string;
      x: number;
      y: number;
      selected: boolean;
      title: string;
    }
  /** Several suggestions folded in one place: a light bulb with their count; a click lists only those. */
  | { kind: "bulb"; count: number; keys: string[]; x: number; y: number; title: string };

const PIN = 18;

/**
 * The pin of each suggestion sits on the corner of the card of its first target that is on the board. A target that
 * is not a card of its own rolls up: one suggestion inside shows its number, several a light bulb with their count.
 * Two pins on one card sit side by side.
 */
export function placePins(
  suggestions: readonly Suggestion[],
  selectedKey: string | undefined,
  spotOf: (id: number) => PinSpot | undefined,
): Pin[] {
  const rolled = new Map<string, { spot: PinSpot; items: Suggestion[] }>();
  const own = new Map<string, number>();
  const pins: Pin[] = [];
  const number = (suggestion: Suggestion, x: number, y: number): Pin => ({
    kind: "number",
    n: suggestion.n,
    key: suggestion.key,
    x,
    y,
    selected: suggestion.key === selectedKey,
    title: `Suggestion ${String(suggestion.n)} · ${suggestion.title}`,
  });
  for (const suggestion of suggestions) {
    let spot: PinSpot | undefined;
    for (const id of suggestion.targetIds) {
      spot = spotOf(id);
      if (spot) break;
    }
    if (!spot) continue;
    if (spot.real) {
      const index = own.get(spot.holder) ?? 0;
      own.set(spot.holder, index + 1);
      pins.push(
        number(suggestion, spot.x + spot.w - PIN / 2 - index * (PIN + 2), spot.y - PIN / 2),
      );
    } else {
      const holder = rolled.get(spot.holder) ?? { spot, items: [] };
      holder.items.push(suggestion);
      rolled.set(spot.holder, holder);
    }
  }
  for (const { spot, items } of rolled.values()) {
    const [only] = items;
    pins.push(
      items.length === 1 && only
        ? number(only, spot.x + spot.w - PIN / 2, spot.y - PIN / 2)
        : {
            kind: "bulb",
            count: items.length,
            keys: items.map((item) => item.key),
            x: spot.x + spot.w - PIN / 2 - 6,
            y: spot.y - PIN / 2,
            title: `${String(items.length)} suggestions inside: click to list them`,
          },
    );
  }
  return pins;
}
