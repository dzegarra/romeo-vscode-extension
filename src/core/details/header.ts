import type { HeaderModel, PlaceModel, TypeMarker } from "../../webview/detailsProtocol";
import { menuLevelOf } from "../menu/target";
import { keyOfUnknown } from "../avatars/descriptor";
import { tagsOf, parentOf } from "../myWork/fields";
import { parseRelations } from "../links/parseRelations";
import { typeInfo } from "../process/processModel";
import { samePath } from "../sprints/paths";
import { fieldText } from "./fields";
import type { DetailsInputs, LinkedItem } from "./inputs";

// The header (012/FR-002, FR-003): every ancestor, type, badges of the board card's fields, area,
// iteration, assignee, design links. Pure.

type Item = NonNullable<DetailsInputs["item"]>;

const hex = (c: string | undefined) => (c ? (c.startsWith("#") ? c : `#${c}`) : undefined);

/** Shown by the header itself: never a badge. */
const NOT_BADGES = new Set(
  ["System.Id", "System.Title", "System.AssignedTo", "System.Tags", "System.State"].map((n) =>
    n.toLowerCase(),
  ),
);

function marker(inputs: DetailsInputs, type: string): TypeMarker {
  const info = inputs.process ? typeInfo(inputs.process, type) : undefined;
  const color = hex(info?.color);
  return {
    name: type,
    ...(color ? { color } : {}),
    ...(info?.icon ? { icon: info.icon } : {}),
  };
}

// A small tag tokenizer for the description's links: no pattern over the whole document.
function tagEnd(html: string, from: number): number {
  let quote = "";
  for (let i = from; i < html.length; i++) {
    const c = html[i]!;
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === ">") return i;
  }
  return -1;
}

function attribute(tag: string, name: string): string | undefined {
  const re = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  for (let m = re.exec(tag); m; m = re.exec(tag)) {
    if (m[1]!.toLowerCase() === name) return m[2] ?? m[3] ?? m[4] ?? "";
  }
  return undefined;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};
const decode = (s: string): string =>
  s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] === "#") {
      const n = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : all;
    }
    return ENTITIES[e.toLowerCase()] ?? all;
  });

/** The `a[href]` of an HTML text with their text, in document order. */
export function linksOf(html: string): { url: string; text: string }[] {
  const out: { url: string; text: string }[] = [];
  let open: { url: string; text: string } | undefined;
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt < 0) {
      if (open) open.text += html.slice(i);
      break;
    }
    // A `<` that opens no tag is text.
    if (!/[a-z/]/i.test(html[lt + 1] ?? "")) {
      if (open) open.text += html.slice(i, lt + 1);
      i = lt + 1;
      continue;
    }
    if (open) open.text += html.slice(i, lt);
    const gt = tagEnd(html, lt + 1);
    if (gt < 0) break;
    const raw = html.slice(lt + 1, gt);
    const closing = raw.startsWith("/");
    const name = /^\/?\s*([a-z][a-z0-9]*)/i.exec(raw.slice(0, 20))?.[1]?.toLowerCase();
    if (name === "a") {
      if (closing) {
        if (open) out.push(open);
        open = undefined;
      } else {
        if (open) out.push(open);
        const href = attribute(raw.slice(1), "href");
        open = href !== undefined ? { url: decode(href).trim(), text: "" } : undefined;
      }
    }
    i = gt + 1;
  }
  if (open) out.push(open);
  return out;
}

const bareHost = (h: string): string => h.toLowerCase().replace(/^www\./, "");

function hostMatches(url: URL, hosts: readonly string[]): boolean {
  const host = bareHost(url.hostname);
  return hosts.some((h) => host === h || host.endsWith(`.${h}`));
}

export function designLinks(
  html: string,
  hosts: readonly string[],
): { label: string; url: string }[] {
  const out: { label: string; url: string }[] = [];
  const seen = new Set<string>();
  for (const l of linksOf(html)) {
    let url: URL;
    try {
      url = new URL(l.url);
    } catch {
      continue;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") continue;
    if (!hostMatches(url, hosts) || seen.has(url.href)) continue;
    seen.add(url.href);
    const text = decode(l.text).replace(/\s+/g, " ").trim();
    out.push({ label: text || bareHost(url.hostname), url: url.href });
  }
  return out;
}

/** Every ancestor, top first; it stops silently at one that was not read, and on a cycle. */
function breadcrumbOf(item: Item, inputs: DetailsInputs): HeaderModel["breadcrumb"] {
  const known = new Map<number, LinkedItem>();
  for (const l of [...inputs.linked, ...(inputs.ancestors ?? [])]) known.set(l.id, l);
  const chain: HeaderModel["breadcrumb"] = [];
  const seen = new Set([item.id]);
  let id = parentOf(item) ?? parseRelations(item.relations).parent;
  while (id !== undefined && !seen.has(id)) {
    const p = known.get(id);
    if (!p) break;
    seen.add(id);
    chain.push({ id, type: marker(inputs, p.type), title: p.title });
    id = p.parent;
  }
  return chain.reverse();
}

/** An area or iteration path as its last segment and the full path. */
function place(path: string | undefined): PlaceModel | undefined {
  if (!path) return undefined;
  const name = path.slice(path.lastIndexOf("\\") + 1);
  return { name: name === "" ? path : name, path };
}

export function buildHeader(item: Item, inputs: DetailsInputs): HeaderModel {
  const header: HeaderModel = {
    type: marker(inputs, item.type),
    menuLevel: menuLevelOf(inputs.team, item.type),
    id: item.id,
    title: fieldText(item.fields["System.Title"]) ?? "",
    badges: [],
    tags: tagsOf(item),
    designLinks: [],
    breadcrumb: breadcrumbOf(item, inputs),
  };

  // Board card fields of the item's type; unknown settings: tags only.
  if (inputs.cardSettings?.status === "known") {
    const names = new Map(inputs.fieldMeta.map((f) => [f.referenceName.toLowerCase(), f.name]));
    for (const ref of inputs.cardSettings.value) {
      if (NOT_BADGES.has(ref.toLowerCase())) continue;
      const value = fieldText(item.fields[ref]);
      if (value === undefined) continue;
      header.badges.push({
        label: names.get(ref.toLowerCase()) ?? ref.slice(ref.lastIndexOf(".") + 1),
        value,
      });
    }
  }

  const area = place(fieldText(item.fields["System.AreaPath"]));
  if (area) header.area = area;
  const iterationPath = fieldText(item.fields["System.IterationPath"]);
  const iteration = place(iterationPath);
  if (iteration && iterationPath) {
    const sprint = inputs.sprints.find((s) => samePath(s.path, iterationPath));
    header.iteration = {
      ...iteration,
      current: sprint?.timeFrame === "current",
    };
  }

  const who = item.fields["System.AssignedTo"];
  const name = fieldText(who);
  if (name) {
    const personKey = keyOfUnknown(who);
    header.assignee = { name, ...(personKey ? { personKey } : {}) };
  }

  const description = item.fields["System.Description"];
  if (typeof description === "string") {
    header.designLinks = designLinks(description, inputs.settings.designLinkHosts);
  }
  return header;
}
