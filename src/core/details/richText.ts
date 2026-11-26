// Rich-text sanitizer (012 research R6): an allow-list over a small hand-written tokenizer.
// Pure: no DOM, no dependency, no regex over the whole document. The output is safe HTML text
// that only ever holds the allowed elements, with `a[href]` (http, https, mailto) and
// `img[src]` (http, https) as the only attributes, always double-quoted and escaped.

const KEEP = new Set([
  "p",
  "div",
  "br",
  "b",
  "strong",
  "i",
  "em",
  "u",
  "s",
  "code",
  "pre",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "blockquote",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "a",
  "img",
]);
const VOID = new Set(["br", "img"]);
/** Removed together with everything inside. `script` and `style` hold raw text (no nesting). */
const RAW_SKIP = new Set(["script", "style"]);
const NESTED_SKIP = new Set(["iframe", "object"]);

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function isAsciiLetter(c: string | undefined): boolean {
  return c !== undefined && ((c >= "a" && c <= "z") || (c >= "A" && c <= "Z"));
}
function isDigit(c: string): boolean {
  return c >= "0" && c <= "9";
}
function isSpace(c: string): boolean {
  return c === " " || c === "\t" || c === "\n" || c === "\r" || c === "\f";
}

function codePoint(n: number): string | undefined {
  if (!Number.isInteger(n) || n <= 0 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) {
    return undefined;
  }
  return String.fromCodePoint(n);
}

/** `&amp;`, `&#65;`, `&#x41;` → text; an unknown or malformed reference stays as typed. */
export function decodeEntities(s: string): string {
  let out = "";
  let i = 0;
  while (i < s.length) {
    const ch = s[i]!;
    if (ch !== "&") {
      out += ch;
      i++;
      continue;
    }
    const semi = s.indexOf(";", i + 1);
    if (semi === -1 || semi - i > 10) {
      out += ch;
      i++;
      continue;
    }
    const body = s.slice(i + 1, semi);
    let decoded: string | undefined;
    if (body.startsWith("#")) {
      const hex = body[1] === "x" || body[1] === "X";
      const digits = body.slice(hex ? 2 : 1);
      let valid = digits !== "";
      for (let k = 0; k < digits.length && valid; k++) {
        const c = digits[k]!;
        valid = isDigit(c) || (hex && ((c >= "a" && c <= "f") || (c >= "A" && c <= "F")));
      }
      if (valid) decoded = codePoint(parseInt(digits, hex ? 16 : 10));
    } else {
      decoded = NAMED[body.toLowerCase()];
    }
    if (decoded === undefined) {
      out += ch;
      i++;
    } else {
      out += decoded;
      i = semi + 1;
    }
  }
  return out;
}

export function escapeText(s: string): string {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
export function escapeAttr(s: string): string {
  return escapeText(s).replaceAll('"', "&quot;");
}

interface Tag {
  name: string;
  closing: boolean;
  attrs: Map<string, string>;
  /** Index after the `>`. */
  end: number;
}

/** Reads a tag starting at `<` (`html[at]`); undefined when it is not one or is never closed. */
function readTag(html: string, at: number): Tag | undefined {
  let i = at + 1;
  let closing = false;
  if (html[i] === "/") {
    closing = true;
    i++;
  }
  if (!isAsciiLetter(html[i])) return undefined;
  const start = i;
  while (i < html.length && !isSpace(html[i]!) && html[i] !== ">" && html[i] !== "/") i++;
  const name = html.slice(start, i).toLowerCase();
  const attrs = new Map<string, string>();
  while (i < html.length) {
    while (i < html.length && (isSpace(html[i]!) || html[i] === "/")) i++;
    if (i >= html.length) return undefined;
    if (html[i] === ">") return { name, closing, attrs, end: i + 1 };
    const nStart = i;
    while (
      i < html.length &&
      !isSpace(html[i]!) &&
      html[i] !== "=" &&
      html[i] !== ">" &&
      html[i] !== "/"
    ) {
      i++;
    }
    const attr = html.slice(nStart, i).toLowerCase();
    while (i < html.length && isSpace(html[i]!)) i++;
    let value = "";
    if (html[i] === "=") {
      i++;
      while (i < html.length && isSpace(html[i]!)) i++;
      const q = html[i];
      if (q === '"' || q === "'") {
        const close = html.indexOf(q, i + 1);
        if (close === -1) return undefined;
        value = html.slice(i + 1, close);
        i = close + 1;
      } else {
        const vStart = i;
        while (i < html.length && !isSpace(html[i]!) && html[i] !== ">") i++;
        value = html.slice(vStart, i);
      }
    }
    if (attr !== "" && !attrs.has(attr)) attrs.set(attr, decodeEntities(value));
  }
  return undefined;
}

/** Index after the closing tag of `name` (case-insensitive), nesting counted when asked. */
function skipElement(html: string, from: number, name: string, nested: boolean): number {
  const lower = html.toLowerCase();
  let depth = 1;
  let i = from;
  for (;;) {
    const lt = lower.indexOf("<", i);
    if (lt === -1) return html.length;
    const closeAt = lower.startsWith(`</${name}`, lt) ? lt : -1;
    if (closeAt !== -1 && !isNameChar(lower[lt + 2 + name.length])) {
      depth--;
      const tag = readTag(html, lt);
      i = tag ? tag.end : lt + 1;
      if (depth === 0 || !nested) return i;
      continue;
    }
    if (nested && lower.startsWith(`<${name}`, lt) && !isNameChar(lower[lt + 1 + name.length])) {
      depth++;
    }
    i = lt + 1;
  }
}
function isNameChar(c: string | undefined): boolean {
  return c !== undefined && (isAsciiLetter(c) || isDigit(c));
}

/** The scheme test works on the value as a browser reads it: no control characters or spaces. */
function safeUrl(raw: string, schemes: readonly string[]): string | undefined {
  let compact = "";
  for (const c of raw) if (c.charCodeAt(0) > 0x20 && c !== " ") compact += c;
  const colon = compact.indexOf(":");
  if (colon <= 0) return undefined;
  const scheme = compact.slice(0, colon).toLowerCase();
  return schemes.includes(scheme) ? compact : undefined;
}

const LIST_BOUNDARY = new Set(["ul", "ol"]);
const CELLS = new Set(["td", "th"]);

/** Allowed HTML of `html`: anything else is dropped, text is kept (scripts, styles etc. are not). */
export function sanitizeRichText(html: string): string {
  const out: string[] = [];
  const stack: string[] = [];

  const closeTop = () => out.push(`</${stack.pop()!}>`);
  const closeUntil = (stop: (n: string) => boolean, boundary: (n: string) => boolean) => {
    // Close open elements down to (and including) the nearest one matching `stop`, if one is
    // found before a boundary; otherwise nothing is closed.
    for (let k = stack.length - 1; k >= 0; k--) {
      const n = stack[k]!;
      if (stop(n)) {
        while (stack.length > k) closeTop();
        return;
      }
      if (boundary(n)) return;
    }
  };

  let i = 0;
  let textStart = 0;
  const flushText = (to: number) => {
    if (to > textStart) out.push(escapeText(decodeEntities(html.slice(textStart, to))));
  };

  while (i < html.length) {
    if (html[i] !== "<") {
      i++;
      continue;
    }
    if (html.startsWith("<!--", i)) {
      flushText(i);
      const close = html.indexOf("-->", i + 4);
      i = close === -1 ? html.length : close + 3;
      textStart = i;
      continue;
    }
    if (html[i + 1] === "!" || html[i + 1] === "?") {
      flushText(i);
      const close = html.indexOf(">", i + 2);
      i = close === -1 ? html.length : close + 1;
      textStart = i;
      continue;
    }
    const tag = readTag(html, i);
    if (!tag) {
      // Not a tag (`a < b`) or one never closed: its `<` is text.
      i++;
      continue;
    }
    flushText(i);
    i = tag.end;
    textStart = i;
    const { name } = tag;

    if (!tag.closing && RAW_SKIP.has(name)) {
      i = skipElement(html, i, name, false);
      textStart = i;
      continue;
    }
    if (!tag.closing && NESTED_SKIP.has(name)) {
      i = skipElement(html, i, name, true);
      textStart = i;
      continue;
    }
    if (!KEEP.has(name)) continue; // dropped; its text stays

    if (tag.closing) {
      if (VOID.has(name)) continue;
      const k = stack.lastIndexOf(name);
      if (k !== -1) while (stack.length > k) closeTop();
      continue;
    }

    // Opening tag of a kept element.
    let attrs = "";
    if (name === "a") {
      const href = safeUrl(tag.attrs.get("href") ?? "", ["http", "https", "mailto"]);
      if (href === undefined) continue; // element dropped, text kept
      attrs = ` href="${escapeAttr(href)}"`;
    } else if (name === "img") {
      const src = safeUrl(tag.attrs.get("src") ?? "", ["http", "https"]);
      if (src === undefined) continue;
      out.push(`<img src="${escapeAttr(src)}">`);
      continue;
    }
    // Implied end tags for the usual unclosed ones.
    if (name === "li")
      closeUntil(
        (n) => n === "li",
        (n) => LIST_BOUNDARY.has(n),
      );
    else if (name === "p")
      closeUntil(
        (n) => n === "p",
        (n) =>
          n !== "b" &&
          n !== "i" &&
          n !== "u" &&
          n !== "em" &&
          n !== "strong" &&
          n !== "s" &&
          n !== "code" &&
          n !== "a",
      );
    else if (CELLS.has(name))
      closeUntil(
        (n) => CELLS.has(n),
        (n) => n === "tr" || n === "table",
      );
    else if (name === "tr") {
      closeUntil(
        (n) => n === "tr",
        (n) => n === "table" || n === "thead" || n === "tbody",
      );
    }
    if (name === "br") {
      out.push("<br>");
      continue;
    }
    out.push(`<${name}${attrs}>`);
    stack.push(name);
  }
  flushText(html.length);
  while (stack.length > 0) closeTop();
  return out.join("");
}

/** True when the sanitized html shows nothing: no text (spaces and `&nbsp;` do not count) and no image. */
export function isEmptyRichText(sanitized: string): boolean {
  if (sanitized.includes("<img")) return false;
  let i = 0;
  while (i < sanitized.length) {
    if (sanitized[i] === "<") {
      const close = sanitized.indexOf(">", i);
      i = close === -1 ? sanitized.length : close + 1;
      continue;
    }
    const c = sanitized[i]!;
    if (!isSpace(c) && c !== " ") return false;
    i++;
  }
  return true;
}

/** The field's html for the page: sanitized, or `undefined` when it is empty (the part is hidden). */
export function richTextHtml(raw: string | undefined | null): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  const clean = sanitizeRichText(raw);
  return isEmptyRichText(clean) ? undefined : clean;
}
