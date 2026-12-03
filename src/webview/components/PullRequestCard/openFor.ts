/** How long a pull request has been open, in calendar days and hours (021 FR-008); undefined: unknown. */
export function openFor(
  openedAt: string | undefined,
  now: number = Date.now(),
): string | undefined {
  if (!openedAt) return undefined;
  const t = Date.parse(openedAt);
  if (!Number.isFinite(t)) return undefined;
  const hours = Math.max(0, Math.floor((now - t) / 3_600_000));
  const days = Math.floor(hours / 24);
  const h = hours % 24;
  const unit = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const parts = [days > 0 ? unit(days, "day") : "", h > 0 ? unit(h, "hour") : ""].filter(Boolean);
  const text = parts.length > 0 ? parts.join(" ") : "less than an hour";
  return `Open for ${text}`;
}
