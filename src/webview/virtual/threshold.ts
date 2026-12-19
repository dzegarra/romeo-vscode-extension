/** A list of up to this many rows is drawn whole; past it only the rows in view (and a margin) are mounted (037 FR-006). */
export const VIRTUAL_THRESHOLD = 100;
/** The same for the People board, whose lanes are tall (cells, cards, meters): a few rows fill the view (056/T017). */
export const BOARD_VIRTUAL_THRESHOLD = 16;
/** Rows kept mounted above and below the view. */
export const OVERSCAN = 8;

export function shouldVirtualize(count: number, threshold: number = VIRTUAL_THRESHOLD): boolean {
  return count > threshold;
}
