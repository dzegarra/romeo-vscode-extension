/** A list of up to this many rows is drawn whole; past it only the rows in view (and a margin) are mounted (037 FR-006). */
export const VIRTUAL_THRESHOLD = 100;
/** Rows kept mounted above and below the view. */
export const OVERSCAN = 8;

export function shouldVirtualize(count: number): boolean {
  return count > VIRTUAL_THRESHOLD;
}
