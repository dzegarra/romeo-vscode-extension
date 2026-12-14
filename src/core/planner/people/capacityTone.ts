// The colour rule of the By person count (051/FR-005): the total (open plus done) against the capacity.
export interface ToneInput {
  planned: number;
  done?: number;
  capacity: number;
  past?: boolean;
  estimated?: boolean;
  neverOver?: boolean;
}

/** `fits` below the capacity (0 included), `full` at it; none for a past sprint, an estimate, no capacity, a guide or over. */
export function capacityTone(m: ToneInput): "fits" | "full" | undefined {
  if (m.past === true || m.estimated === true || m.neverOver === true || m.capacity <= 0)
    return undefined;
  const total = Math.round((m.planned + (m.done ?? 0)) * 10) / 10;
  if (total < m.capacity) return "fits";
  return total === m.capacity ? "full" : undefined;
}
