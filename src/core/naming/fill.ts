// Name templates (025 US5, FR-014..FR-016): a template such as `{type}/{module}/{id}-{title}` is
// split into the questions still to ask. Known placeholders come filled by the caller; every other
// `{name}` is a list placeholder (its `naming.lists` entry; an empty or missing list asks free text);
// `{text}` is always free text and comes last. A name made by a template is parsed back with it to
// preselect values (a PR from its branch). Pure: no name, word or module is built in (constitution I).

export type NameStep =
  | { kind: "list"; name: string; values: string[]; preselected?: string }
  | { kind: "text"; name: string };

export const TEXT_PLACEHOLDER = "text";

export type NamingLists = Readonly<Record<string, readonly string[]>>;
/** `{ <name>: { from, values } }`: the value of `from` picks the value of `<name>`. */
export type ValueMaps = Readonly<
  Record<string, { from: string; values: Readonly<Record<string, string>> }>
>;

const TOKEN = /\{([^{}/\\]+)\}/g;

/** The placeholder names of a template, each once, in order. */
export function placeholdersOf(template: string): string[] {
  const names: string[] = [];
  for (const m of template.matchAll(TOKEN)) {
    const n = m[1]!;
    if (!names.includes(n)) names.push(n);
  }
  return names;
}

/** The template with every `{name}` replaced by its value (an unknown name by nothing). */
export function fillTemplate(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(TOKEN, (_, n: string) => values[n] ?? "");
}

/**
 * The values a name has when read with its template, or undefined when it does not fit. `{id}`
 * reads digits, any other placeholder one folder part or less; the rest of the template is literal.
 */
export function parseWithTemplate(
  template: string,
  name: string,
): Record<string, string> | undefined {
  const bare = name.replace(/^refs\/heads\//, "");
  const order: string[] = [];
  let source = "";
  let last = 0;
  for (const m of template.matchAll(TOKEN)) {
    source += escapeRegExp(template.slice(last, m.index));
    last = m.index + m[0].length;
    order.push(m[1]!);
    source += m[1] === "id" ? "(\\d+)" : "([^/]+?)";
  }
  source += escapeRegExp(template.slice(last));
  if (order.length === 0) return undefined;
  const hit = new RegExp(`^${source}$`).exec(bare);
  if (!hit) return undefined;
  const out: Record<string, string> = {};
  order.forEach((n, i) => {
    if (!(n in out)) out[n] = hit[i + 1]!;
  });
  return out;
}

function escapeRegExp(text: string): string {
  return text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
}

export interface StepsInput {
  template: string;
  /** Placeholders the caller fills itself (`id`, `title`, `type`, `user`, `ids`, ...). */
  known: readonly string[];
  lists: NamingLists;
  valueMaps?: ValueMaps;
  /** Values read from the source branch with its template (FR-016); absent when it does not fit. */
  fromBranch?: Readonly<Record<string, string>> | undefined;
}

/** The value a list placeholder starts with: the same placeholder read from the branch, else its value map. */
function preselect(
  name: string,
  values: readonly string[],
  fromBranch: Readonly<Record<string, string>>,
  maps: ValueMaps,
): string | undefined {
  const direct = fromBranch[name];
  if (direct !== undefined && values.includes(direct)) return direct;
  const map = maps[name];
  const mapped = map === undefined ? undefined : map.values[fromBranch[map.from] ?? ""];
  return mapped !== undefined && values.includes(mapped) ? mapped : undefined;
}

/** The questions to ask, in template order: list placeholders (or free text when the list is empty), then `{text}`. */
export function nameSteps(i: StepsInput): NameStep[] {
  const steps: NameStep[] = [];
  let text = false;
  for (const name of placeholdersOf(i.template)) {
    if (i.known.includes(name)) continue;
    if (name === TEXT_PLACEHOLDER) {
      text = true;
      continue;
    }
    const values = [...(i.lists[name] ?? [])].filter((v) => v.trim() !== "");
    if (values.length === 0) {
      steps.push({ kind: "text", name });
      continue;
    }
    const preselected = preselect(name, values, i.fromBranch ?? {}, i.valueMaps ?? {});
    steps.push(
      preselected === undefined
        ? { kind: "list", name, values }
        : { kind: "list", name, values, preselected },
    );
  }
  if (text) steps.push({ kind: "text", name: TEXT_PLACEHOLDER });
  return steps;
}
