import type { StatusBarLabel } from "./inputs";

// The status bar settings after checking (011 research R8, FR-006): anything invalid is the default.

export const DEFAULT_MAX_ITEMS = 3;

export interface StatusBarSettings {
  enabled: boolean;
  label: StatusBarLabel;
  maxItems: number;
}

export function normalizeStatusBarSettings(raw: {
  enabled?: unknown;
  label?: unknown;
  maxItems?: unknown;
}): StatusBarSettings {
  const { enabled, label, maxItems } = raw;
  return {
    enabled: enabled !== false,
    label: label === "idAndTitle" ? "idAndTitle" : "id",
    maxItems:
      typeof maxItems === "number" &&
      Number.isInteger(maxItems) &&
      maxItems >= 1
        ? maxItems
        : DEFAULT_MAX_ITEMS,
  };
}
