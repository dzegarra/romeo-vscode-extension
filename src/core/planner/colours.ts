/** Colours of the Release planner: a stable hue per Epic (or Feature, team), never two equal side by side, and the shade of a card. Pure */

/** The hues of the design (dark theme). No red or amber: those mean errors and warnings */
export const PALETTE = [
  "#5AA2FF",
  "#A98BFF",
  "#39C5B0",
  "#E58AC8",
  "#C9A97A",
  "#9DBE5A",
  "#4FC3E8",
  "#D7B4F0",
] as const;

/** The same hues, darker, for the light theme (contrast against a white background) */
export const PALETTE_LIGHT = [
  "#1F6FD6",
  "#6B4BD6",
  "#13806F",
  "#B8408F",
  "#8A6A32",
  "#5F7E1F",
  "#1479A6",
  "#8C4FB5",
] as const;

/** For what has no grouping to colour it */
export const NEUTRAL_HUE = "#8390a1";

export const isHexColour = (value: unknown): value is string =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

/** The light variant of a hue of the palette; any other colour stays as it is */
export function lightVariant(hex: string): string {
  const index = PALETTE.findIndex((colour) => colour.toLowerCase() === hex.toLowerCase());
  return PALETTE_LIGHT[index] ?? hex;
}

/** The hue for the theme: the palette has a darker variant for the light theme */
export const themedHue = (hue: string, light: boolean): string => (light ? lightVariant(hue) : hue);

/** A stable index of the palette for a key (an Epic id): the same key always gives the same one */
export function preferredIndex(key: string | number): number {
  let hash = 2166136261;
  for (const char of String(key)) {
    hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 16777619) >>> 0;
  }
  return hash % PALETTE.length;
}

export type Overrides = Readonly<Partial<Record<string, string>>>;

/**
 * The colour of each key of a lane, in lane order: the stable preferred hue of the key, or the next free one when it
 * is the colour of the key just before. A colour the user chose (`overrides`, hex) wins, and the next key then avoids it too
 */
export function colourLane(
  keys: readonly (string | number)[],
  overrides: Overrides = {},
): string[] {
  const result: string[] = [];
  for (const key of keys) {
    const chosen = overrides[String(key)];
    if (chosen !== undefined && isHexColour(chosen)) {
      result.push(chosen.toLowerCase());
      continue;
    }
    const before = result.at(-1)?.toLowerCase();
    let index = preferredIndex(key);
    for (
      let tries = 0;
      tries < PALETTE.length && PALETTE[index]?.toLowerCase() === before;
      tries += 1
    ) {
      index = (index + 1) % PALETTE.length;
    }
    result.push(PALETTE[index] ?? NEUTRAL_HUE);
  }
  return result;
}

/** The colour of one key without lane context */
export const colourOf = (key: string | number, overrides: Overrides = {}): string =>
  colourLane([key], overrides)[0] ?? NEUTRAL_HUE;

/** The hue of a team: its place in the list of teams of the plan, or neutral when it is not in it */
export function teamHue(team: string | undefined, teams: readonly string[]): string {
  const index = team === undefined ? -1 : teams.indexOf(team);
  return PALETTE[index % PALETTE.length] ?? NEUTRAL_HUE;
}

/** The state of a card on the board, from the state category of its work item (never from a state name) */
/** Proposed → new, InProgress → committed, Resolved and Completed → done (FR-008) */
export type Tone = "new" | "committed" | "done";
export type BadgeLevel = "error" | "warn" | "soft";
export type Shade = Tone | "light" | "medium" | "strong";
export type ShadeBy = "readiness" | "risk";

/** Readiness: the tone of the state. Risk: light without warning, medium with warnings, strong with errors */
export function shadeOf(tone: Tone, badgeLevels: readonly BadgeLevel[], by: ShadeBy): Shade {
  if (by === "readiness" || tone === "done") {
    return tone;
  }
  if (badgeLevels.includes("error")) {
    return "strong";
  }
  return badgeLevels.includes("warn") ? "medium" : "light";
}

const TONE_ORDER: readonly Tone[] = ["new", "committed", "done"];

/** The tone of an Epic card: the least advanced of its open Features; Done when none is open */
export function groupTone(group: {
  allDone: boolean;
  features: readonly { tone: Tone; done: boolean }[];
}): Tone {
  if (group.allDone) {
    return "done";
  }
  return group.features
    .filter((feature) => !feature.done)
    .reduce<Tone>(
      (least, feature) =>
        TONE_ORDER.indexOf(feature.tone) < TONE_ORDER.indexOf(least) ? feature.tone : least,
      "done",
    );
}
