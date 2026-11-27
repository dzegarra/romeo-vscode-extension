// Images of a sanitized rich-text field (012 research R6). The host downloads those on the
// organization's host (they need the token) and the page gets `data:` URIs; every other image
// becomes a link, since the page's CSP loads no remote image. Pure.

import { decodeEntities, escapeAttr, escapeText } from "./richText";

const IMG_OPEN = '<img src="';

/** Every `img` of sanitized html as `[start, end, decoded src]`. The sanitizer's output shape is fixed. */
function scanImages(html: string): { start: number; end: number; src: string }[] {
  const found: { start: number; end: number; src: string }[] = [];
  let i = 0;
  for (;;) {
    const start = html.indexOf(IMG_OPEN, i);
    if (start === -1) return found;
    const q = html.indexOf('"', start + IMG_OPEN.length);
    const close = q === -1 ? -1 : html.indexOf(">", q);
    if (close === -1) return found;
    found.push({
      start,
      end: close + 1,
      src: decodeEntities(html.slice(start + IMG_OPEN.length, q)),
    });
    i = close + 1;
  }
}

/**
 * Whether `src` is an image of the organization `org` (the name in the connection, e.g.
 * `contoso`): `https://dev.azure.com/{org}/…` or `https://{org}.visualstudio.com/…`.
 */
export function isOrganizationImage(src: string, org: string): boolean {
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  const o = org.trim().toLowerCase();
  if (o === "") return false;
  const host = url.hostname.toLowerCase();
  if (host === "dev.azure.com") {
    let first: string;
    try {
      first = decodeURIComponent(url.pathname.split("/")[1] ?? "");
    } catch {
      return false;
    }
    return first.toLowerCase() === o;
  }
  return host === `${o}.visualstudio.com`;
}

/** The distinct sources (decoded, in order) of the organization's images in sanitized `html`. */
export function imageSources(html: string, org: string): string[] {
  const seen = new Set<string>();
  for (const { src } of scanImages(html)) if (isOrganizationImage(src, org)) seen.add(src);
  return [...seen];
}

/** "Image: example.com/mockup.png": the host and path of the source, no scheme. */
export function imageLabel(src: string): string {
  try {
    const u = new URL(src);
    return `Image: ${u.host}${u.pathname === "/" ? "" : u.pathname}`;
  } catch {
    return `Image: ${src.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")}`;
  }
}

/**
 * Each `img` whose source has a data URI in `dataUris` (keyed by the source `imageSources`
 * returned) gets it; every other image (other host, failed download) becomes
 * a link, `<a href="url" data-external-image>Image: host/path</a>`. Nothing else changes.
 */
export function embedImages(
  html: string,
  dataUris: ReadonlyMap<string, string> | Readonly<Record<string, string>>,
): string {
  const lookup = (src: string): string | undefined =>
    dataUris instanceof Map
      ? dataUris.get(src)
      : Object.hasOwn(dataUris, src)
        ? (dataUris as Record<string, string>)[src]
        : undefined;
  let out = "";
  let at = 0;
  for (const { start, end, src } of scanImages(html)) {
    out += html.slice(at, start);
    const data = lookup(src);
    out +=
      data !== undefined && data.startsWith("data:image/")
        ? `${IMG_OPEN}${escapeAttr(data)}">`
        : `<a href="${escapeAttr(src)}" data-external-image="">${escapeText(imageLabel(src))}</a>`;
    at = end;
  }
  return out + html.slice(at);
}
