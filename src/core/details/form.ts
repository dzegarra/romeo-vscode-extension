// A work item type's form (012/FR-006, API-PROCX-22, 24): the groups and fields of the Details tab
// of the project type's `xmlForm`, in document order. A small tokenizer, not a DOM: the extension
// host has no DOMParser. Pure.

export interface FormField {
  /** The field's reference name. */
  ref: string;
  /** The form's label with its `&` accelerator removed; empty when the form gives none. */
  label: string;
}

export interface FormGroup {
  /** The group heading; empty for fields outside any labelled group. */
  label: string;
  fields: FormField[];
}

export interface TypeForm {
  groups: FormGroup[];
}

/** Controls that are not fields of the Details box. */
const SKIPPED_CONTROLS = new Set(
  [
    "LinksControl",
    "DeploymentsControl",
    "LabelControl",
    "WorkItemLogControl",
    "AttachmentsControl",
    // Rich text has its own sections in the main column (FR-005).
    "HtmlFieldControl",
  ].map((t) => t.toLowerCase()),
);

/** Shown by the header or the state bar, or the rich text's: never in the box. In header order (030 lists them). */
export const HEADER_REFS: readonly string[] = [
  "System.Id",
  "System.Title",
  "System.State",
  "System.Reason",
  "System.AssignedTo",
  "System.AreaPath",
  "System.IterationPath",
  "System.ChangedDate",
];

const HEADER_FIELDS = new Set(HEADER_REFS.map((n) => n.toLowerCase()));

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

function decode(s: string): string {
  return s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] === "#") {
      const n = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : all;
    }
    return ENTITIES[e.toLowerCase()] ?? all;
  });
}

/** `Assi&gned To` → `Assigned To`; `&&` is a literal `&`. */
function stripAccelerator(label: string): string {
  return label
    .split("&&")
    .map((part) => part.replace(/&/g, ""))
    .join("&")
    .trim();
}

interface Tag {
  name: string;
  closing: boolean;
  selfClosing: boolean;
  attrs: Map<string, string>;
}

/** The tag that starts after `<` at `from`, and where it ends (index of its `>`), or undefined. */
function readTag(xml: string, from: number): { tag: Tag; end: number } | undefined {
  let i = from;
  const closing = xml[i] === "/";
  if (closing) i++;
  const nameStart = i;
  while (i < xml.length && /[A-Za-z0-9_:.-]/.test(xml[i]!)) i++;
  if (i === nameStart) return undefined;
  const name = xml.slice(nameStart, i);
  const attrs = new Map<string, string>();
  let selfClosing = false;
  while (i < xml.length) {
    const c = xml[i]!;
    if (c === ">") return { tag: { name, closing, selfClosing, attrs }, end: i };
    if (c === "/") {
      selfClosing = true;
      i++;
    } else if (/\s/.test(c)) i++;
    else {
      const keyStart = i;
      while (i < xml.length && !/[\s=/>]/.test(xml[i]!)) i++;
      const key = xml.slice(keyStart, i);
      while (i < xml.length && /\s/.test(xml[i]!)) i++;
      let value = "";
      if (xml[i] === "=") {
        i++;
        while (i < xml.length && /\s/.test(xml[i]!)) i++;
        const q = xml[i];
        if (q === '"' || q === "'") {
          const close = xml.indexOf(q, i + 1);
          if (close < 0) return undefined;
          value = xml.slice(i + 1, close);
          i = close + 1;
        } else {
          const vs = i;
          while (i < xml.length && !/[\s>]/.test(xml[i]!)) i++;
          value = xml.slice(vs, i);
        }
      }
      if (key) attrs.set(key.toLowerCase(), decode(value));
      selfClosing = false;
    }
  }
  return undefined;
}

interface Frame {
  name: string;
  /** The group instance that owns the controls below: the nearest labelled `Group`. */
  group: number;
}

/**
 * The groups and fields of the first tab (Details) of a form, in document order. Header-only
 * fields and controls that are not fields are skipped, and so are groups left empty. `undefined`
 * when the text has no tab at all (not a form: constitution II, the page shows the plain list).
 */
export function parseForm(xml: string): TypeForm | undefined {
  const groups = new Map<number, FormGroup>();
  const order: number[] = [];
  const stack: Frame[] = [];
  const labels = new Map<number, string>([[0, ""]]);
  let nextGroup = 1;
  let tab = 0; // 0 before the first tab, 1 inside it, 2 after it
  let tabDepth = -1;
  let seenTab = false;

  let i = 0;
  while (i < xml.length) {
    const lt = xml.indexOf("<", i);
    if (lt < 0) break;
    if (xml.startsWith("<!--", lt)) {
      const e = xml.indexOf("-->", lt + 4);
      if (e < 0) break;
      i = e + 3;
      continue;
    }
    if (xml.startsWith("<?", lt) || xml.startsWith("<!", lt)) {
      const e = xml.indexOf(">", lt + 2);
      if (e < 0) break;
      i = e + 1;
      continue;
    }
    const read = readTag(xml, lt + 1);
    if (!read) {
      i = lt + 1;
      continue;
    }
    i = read.end + 1;
    const { tag } = read;
    const name = tag.name.toLowerCase();

    if (tag.closing) {
      // Pop to the matching open element (a stray close tag pops nothing).
      for (let k = stack.length - 1; k >= 0; k--) {
        if (stack[k]!.name === name) {
          stack.length = k;
          break;
        }
      }
      if (tab === 1 && stack.length <= tabDepth) tab = 2;
      if (tab === 2) break;
      continue;
    }

    const parentGroup = stack.length > 0 ? stack[stack.length - 1]!.group : 0;
    let group = parentGroup;

    if (name === "tab" && tab === 0) {
      tab = 1;
      seenTab = true;
      tabDepth = stack.length;
    } else if (tab === 1 && name === "group") {
      const label = stripAccelerator(tag.attrs.get("label") ?? "");
      if (label !== "") {
        group = nextGroup++;
        labels.set(group, label);
      }
    } else if (tab === 1 && name === "control") {
      const ref = tag.attrs.get("fieldname") ?? "";
      const type = (tag.attrs.get("type") ?? "").toLowerCase();
      if (ref !== "" && !SKIPPED_CONTROLS.has(type) && !HEADER_FIELDS.has(ref.toLowerCase())) {
        let g = groups.get(parentGroup);
        if (!g) {
          g = { label: labels.get(parentGroup) ?? "", fields: [] };
          groups.set(parentGroup, g);
          order.push(parentGroup);
        }
        if (!g.fields.some((f) => f.ref.toLowerCase() === ref.toLowerCase())) {
          g.fields.push({
            ref,
            label: stripAccelerator(tag.attrs.get("label") ?? ""),
          });
        }
      }
    }
    if (!tag.selfClosing) stack.push({ name, group });
  }

  if (!seenTab) return undefined;
  return { groups: order.map((k) => groups.get(k)!) };
}
