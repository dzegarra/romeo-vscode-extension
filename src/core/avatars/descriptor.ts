/** A person's graph descriptor, the key of their photo (016 plan, Decisions). */
export type PersonKey = string;

const PERSON_KEY = /^[a-z0-9]{2,10}\.[A-Za-z0-9_-]+$/i;
const MAX_LENGTH = 512;

export function isPersonKey(value: unknown): value is PersonKey {
  return typeof value === "string" && value.length <= MAX_LENGTH && PERSON_KEY.test(value);
}

export interface HasDescriptor {
  descriptor?: string;
  _links?: { avatar?: { href?: string } };
}

/** `descriptor`, else the last segment of `_links.avatar.href` (PR reviewers, API-PPL-3). */
export function descriptorOf(identity: HasDescriptor | undefined): PersonKey | undefined {
  if (!identity) return undefined;
  if (isPersonKey(identity.descriptor)) return identity.descriptor;
  const href = identity._links?.avatar?.href;
  if (!href) return undefined;
  const path = href.split(/[?#]/)[0] ?? "";
  const last = path.split("/").filter(Boolean).pop();
  return isPersonKey(last) ? last : undefined;
}

/** The key of an identity read as `unknown` (a work item field, a thread author): none unless it carries one. */
export function keyOfUnknown(value: unknown): PersonKey | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const o = value as Record<string, unknown>;
  const links = o["_links"];
  const avatar =
    typeof links === "object" && links !== null
      ? (links as Record<string, unknown>)["avatar"]
      : undefined;
  const href =
    typeof avatar === "object" && avatar !== null
      ? (avatar as Record<string, unknown>)["href"]
      : undefined;
  return descriptorOf({
    ...(typeof o["descriptor"] === "string" ? { descriptor: o["descriptor"] } : {}),
    ...(typeof href === "string" ? { _links: { avatar: { href } } } : {}),
  });
}
