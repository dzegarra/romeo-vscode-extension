import { DEFAULT_DETAILS_SETTINGS, type ConfirmStateMove, type DetailsSettings } from "./inputs";

// The `romeo-azdo.details.*` settings after checking (012 contracts/settings.md): anything invalid is the default.

const MODES: readonly ConfirmStateMove[] = ["never", "completedOrRemoved", "always"];

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

/** Lower case, no leading `www.`, empty entries removed, duplicates dropped. */
export function normalizeHosts(v: unknown): string[] {
  const hosts = strings(v)
    .map((h) =>
      h
        .trim()
        .toLowerCase()
        .replace(/^www\./, ""),
    )
    .filter((h) => h !== "");
  return [...new Set(hosts)];
}

export function normalizeDetailsSettings(raw: {
  designLinkHosts?: unknown;
  beforeCompletionFields?: unknown;
  beforeCompletionTags?: unknown;
  confirmStateMove?: unknown;
}): DetailsSettings {
  const trimmed = (v: unknown): string[] =>
    strings(v)
      .map((s) => s.trim())
      .filter((s) => s !== "");
  return {
    designLinkHosts: Array.isArray(raw.designLinkHosts)
      ? normalizeHosts(raw.designLinkHosts)
      : [...DEFAULT_DETAILS_SETTINGS.designLinkHosts],
    beforeCompletionFields: trimmed(raw.beforeCompletionFields),
    beforeCompletionTags: trimmed(raw.beforeCompletionTags),
    confirmStateMove: MODES.find((m) => m === raw.confirmStateMove) ?? "completedOrRemoved",
  };
}
