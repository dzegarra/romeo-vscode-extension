// Branch names (007 FR-004): a template filled from the item, and git's own rules for a ref name
// (`git check-ref-format`). No naming convention is built in: the default only joins id and title
// (constitution I).

export const DEFAULT_NAME_TEMPLATE = "{id}-{title}";
export const MAX_NAME_LENGTH = 50;

export interface NameInput {
  id: number;
  title: string;
  type: string;
  /** The user's display name. */
  user: string;
}

/** Lower case, accents dropped, anything but letters and digits as one dash, no dash at the ends. */
function slug(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** The proposed branch name: the template's tokens `{id}`, `{title}`, `{type}`, `{user}` filled. */
export function branchName(template: string, input: NameInput): string {
  const values: Record<string, string> = {
    id: String(input.id),
    title: slug(input.title),
    type: slug(input.type),
    user: slug(input.user),
  };
  const filled = template.replace(/\{(id|title|type|user)\}/g, (_, k: string) => values[k] ?? "");
  const cleaned = filled
    .replace(/-{2,}/g, "-")
    .replace(/\/{2,}/g, "/")
    .replace(/\/-|-\//g, "/")
    .replace(/^[-/]+/, "");
  return cleaned.slice(0, MAX_NAME_LENGTH).replace(/[-/.]+$/, "");
}

function hasControlCharacter(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 32 || c === 127) return true;
  }
  return false;
}

/** Why git would refuse the name, or undefined when it is a valid branch name. */
export function refNameProblem(name: string): string | undefined {
  if (name === "") return "The name is empty.";
  if (name === "@") return "The name cannot be a single @.";
  if (hasControlCharacter(name)) return "The name has a control character.";
  if (/ /.test(name)) return "The name cannot have a space.";
  if (/\.\./.test(name)) return "The name cannot have '..'.";
  if (/[~^:?*[\\]/.test(name)) return "The name cannot have any of ~ ^ : ? * [ \\.";
  if (/@\{/.test(name)) return "The name cannot have '@{'.";
  if (name.startsWith("-")) return "The name cannot start with '-'.";
  if (name.startsWith("/") || name.endsWith("/")) return "The name cannot start or end with '/'.";
  if (/\/\//.test(name)) return "The name cannot have '//'.";
  if (name.endsWith(".")) return "The name cannot end with '.'.";
  for (const part of name.split("/")) {
    if (part.startsWith(".")) return "A part of the name cannot start with '.'.";
    if (part.endsWith(".lock")) return "A part of the name cannot end with '.lock'.";
  }
  return undefined;
}

export const validRefName = (name: string): boolean => refNameProblem(name) === undefined;
