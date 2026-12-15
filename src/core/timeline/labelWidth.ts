// The width of the Sprint timeline's pinned label column (014 T040): pure rules shared by the page
// (clamp, keys) and the host (what it stores and accepts). One width per user, both densities.

export const DEFAULT_LABEL_WIDTH = 300;
export const MIN_LABEL_WIDTH = 200;
/** The most a stored or posted width can be, whatever the panel (a sanity bound, not the UI max). */
export const LABEL_WIDTH_LIMIT = 4000;
export const LABEL_WIDTH_STEP = 16;
const MAX_RATIO = 0.6;

/** The widest the column may be in a panel of `panelWidth` px: 60%, but never under the minimum. */
export const maxLabelWidth = (panelWidth: number, min = MIN_LABEL_WIDTH): number =>
  Math.max(min, Math.floor(panelWidth * MAX_RATIO));

/** `width` kept between the minimum and the maximum of the panel (the minimum wins in a tiny panel). */
export function clampLabelWidth(width: number, panelWidth: number, min = MIN_LABEL_WIDTH): number {
  return Math.min(Math.max(Math.round(width), min), maxLabelWidth(panelWidth, min));
}

/** A stored or posted value as a usable width, else the default. */
export function sanitizeLabelWidth(value: unknown): number {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= MIN_LABEL_WIDTH &&
    value <= LABEL_WIDTH_LIMIT
    ? Math.round(value)
    : DEFAULT_LABEL_WIDTH;
}

/** The width after a key on the separator, or `undefined` when the key does nothing. */
export function widthAfterKey(
  key: string,
  current: number,
  panelWidth: number,
  min = MIN_LABEL_WIDTH,
): number | undefined {
  switch (key) {
    case "ArrowLeft":
      return clampLabelWidth(current - LABEL_WIDTH_STEP, panelWidth, min);
    case "ArrowRight":
      return clampLabelWidth(current + LABEL_WIDTH_STEP, panelWidth, min);
    case "Home":
      return min;
    case "End":
      return maxLabelWidth(panelWidth, min);
    case "Enter":
      return clampLabelWidth(DEFAULT_LABEL_WIDTH, panelWidth, min);
    default:
      return undefined;
  }
}
