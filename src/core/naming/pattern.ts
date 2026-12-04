// The live check of a name or a title (025 FR-017): a regular expression from the settings,
// case ignored. Empty or invalid is off; the caller logs an invalid one once (`invalid`). The
// check only warns: the user can still accept the name.

export interface NamePattern {
  regex: RegExp | undefined;
  /** The text of the setting, for the warning. */
  text: string;
  /** True when the setting is not empty and not a valid regular expression. */
  invalid: boolean;
}

export function parsePattern(source: unknown): NamePattern {
  const text = typeof source === "string" ? source.trim() : "";
  if (text === "") return { regex: undefined, text, invalid: false };
  try {
    return { regex: new RegExp(text, "i"), text, invalid: false };
  } catch {
    return { regex: undefined, text, invalid: true };
  }
}

/** The warning for a value that misses the pattern, or undefined (match, empty value or pattern off). */
export function patternWarning(pattern: NamePattern, value: string): string | undefined {
  if (pattern.regex === undefined || value.trim() === "") return undefined;
  return pattern.regex.test(value) ? undefined : `Does not match the team pattern ${pattern.text}`;
}
