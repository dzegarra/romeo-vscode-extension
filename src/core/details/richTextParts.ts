import type { RichTextModel } from "../../webview/detailsProtocol";
import { embedImages, imageSources } from "./images";
import type { FieldMeta } from "./inputs";
import { richTextHtml } from "./richText";

/** The html fields with a value, sanitized: the description first, then in metadata order. */
function sanitizedParts(
  fields: Readonly<Record<string, unknown>>,
  fieldMeta: readonly FieldMeta[],
): RichTextModel[] {
  const html = fieldMeta.filter((f) => f.type === "html");
  const isDescription = (ref: string) => ref.toLowerCase() === "system.description";
  const ordered = [
    ...html.filter((f) => isDescription(f.referenceName)),
    ...html.filter((f) => !isDescription(f.referenceName)),
  ];
  const out: RichTextModel[] = [];
  for (const f of ordered) {
    const raw = fields[f.referenceName];
    const clean = richTextHtml(typeof raw === "string" ? raw : undefined);
    if (clean !== undefined) out.push({ label: f.name, html: clean });
  }
  return out;
}

/**
 * The organization images of the item's rich text, to download. They come from the fields, not
 * from `buildRichText`: there an image not downloaded yet is already a link.
 */
export function richTextImages(
  fields: Readonly<Record<string, unknown>>,
  fieldMeta: readonly FieldMeta[],
  org: string,
): string[] {
  return [...new Set(sanitizedParts(fields, fieldMeta).flatMap((p) => imageSources(p.html, org)))];
}

/**
 * The item's rich-text parts (FR-005): every `html` field of the type with a value, the
 * description first, then in field metadata order; labelled from the metadata. Organization
 * images are put in as `data:` URIs where `dataUris` has them, the others become links.
 */
export function buildRichText(
  fields: Readonly<Record<string, unknown>>,
  fieldMeta: readonly FieldMeta[],
  dataUris: Readonly<Record<string, string>> = {},
): RichTextModel[] {
  return sanitizedParts(fields, fieldMeta).map((p) => ({
    ...p,
    html: embedImages(p.html, dataUris),
  }));
}
