/** How long a kept avatar answer holds (FR-008, FR-010). */
export type AvatarKind = "photo" | "none" | "failed";

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

const TTL: Record<AvatarKind, number> = { photo: 7 * DAY_MS, none: DAY_MS, failed: HOUR_MS };

export function ttlOf(kind: AvatarKind): number {
  return TTL[kind];
}

export function expiresAt(kind: AvatarKind, readAt: number): number {
  return readAt + TTL[kind];
}

/** An entry read in the future (the clock moved back) counts as expired. */
export function isExpired(kind: AvatarKind, readAt: number, now: number): boolean {
  return readAt > now || now >= expiresAt(kind, readAt);
}
