// The web address of a section of the people-and-capacity guide, built from the extension's own `repository.url`
// (package.json), never written in code. Pure.

/** `repository` is the package.json field (a string or `{ url }`); none or no usable address: undefined. */
export function guideUrl(repository: unknown, anchor: string): string | undefined {
  const raw =
    typeof repository === "string"
      ? repository
      : typeof repository === "object" && repository !== null
        ? (repository as { url?: unknown }).url
        : undefined;
  if (typeof raw !== "string") return undefined;
  const base = raw
    .trim()
    .replace(/^git\+/, "")
    .replace(/\.git$/, "")
    .replace(/\/+$/, "");
  if (!/^https?:\/\//.test(base)) return undefined;
  return `${base}/blob/main/docs/guide/people-and-capacity.md#${encodeURIComponent(anchor)}`;
}
