// Placeholders {id} {type} {state} {referenceName} of the command sources (029 FR-012). Pure.

export interface PlaceholderValues {
  id: string | number;
  type: string;
  state: string;
  referenceName: string;
}

export type ShellFlavor = "posix" | "windows";

/** POSIX: '…' with ' as '\'' . Windows cmd: "…" with " as "". */
export function shellQuote(value: string, flavor: ShellFlavor): string {
  return flavor === "posix"
    ? `'${value.replace(/'/g, `'\\''`)}'`
    : `"${value.replace(/"/g, '""')}"`;
}

const PATTERN = /\{(id|type|state|referenceName)\}/g;

/** Replaces the placeholders; `quote` is applied to each value (omit for none). */
export function substitute(
  template: string,
  values: PlaceholderValues,
  quote?: (value: string) => string,
): string {
  return template.replace(PATTERN, (_m, key: keyof PlaceholderValues) => {
    const v = String(values[key]);
    return quote ? quote(v) : v;
  });
}

/** Command line with each value shell-quoted for the platform's shell. */
export function commandLine(
  template: string,
  values: PlaceholderValues,
  flavor: ShellFlavor,
): string {
  return substitute(template, values, (v) => shellQuote(v, flavor));
}

/** Args of a VS Code command: placeholders in strings (also nested), other values untouched. */
export function substituteArgs(args: unknown[], values: PlaceholderValues): unknown[] {
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return substitute(v, values);
    if (Array.isArray(v)) return v.map(walk);
    if (typeof v === "object" && v !== null) {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    }
    return v;
  };
  return args.map(walk);
}
