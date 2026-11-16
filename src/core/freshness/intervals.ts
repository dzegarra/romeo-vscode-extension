// The refresh intervals from the settings (006 FR-006, T012): fast default 120 s, never under
// 30 s; slow default 10 min, never shorter than the fast one. A value that is not a number (a
// hand-edited settings.json) gives the default.

export const DEFAULT_FAST_SECONDS = 120;
export const MIN_FAST_SECONDS = 30;
export const DEFAULT_SLOW_MINUTES = 10;

const num = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? v : undefined;

export function refreshIntervals(
  fastSeconds: unknown,
  slowMinutes: unknown,
): { fastMs: number; slowMs: number } {
  const fastMs = Math.max(MIN_FAST_SECONDS, num(fastSeconds) ?? DEFAULT_FAST_SECONDS) * 1000;
  const slowMs = Math.max(fastMs, (num(slowMinutes) ?? DEFAULT_SLOW_MINUTES) * 60_000);
  return { fastMs, slowMs };
}
