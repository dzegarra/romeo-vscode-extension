// The avatar messages shared by the three pages (016, plan "Messages"): the page asks for the
// photos of the people it draws, the host answers with data: URIs. Defined once; the three
// protocols use these types and the validator.

import { isPersonKey, type PersonKey } from "../core/avatars/descriptor";

/** The most keys one `avatarsWanted` carries; the page splits longer lists with it. */
export const MAX_AVATAR_KEYS = 200;

/** Page → host. */
export interface AvatarsWantedMessage {
  type: "avatarsWanted";
  keys: PersonKey[];
}

/** Host → page. `photos`: a `data:` URI, or null for an entry that became no photo. `full`
 * replaces the page's map instead of merging into it. */
export interface AvatarsHostMessage {
  type: "avatars";
  enabled: boolean;
  me?: PersonKey;
  photos: Record<PersonKey, string | null>;
  full?: boolean;
}

/** The keys of an `avatarsWanted`, or `undefined` for more than the limit or any bad key. */
export function parseAvatarKeys(keys: unknown): PersonKey[] | undefined {
  if (!Array.isArray(keys) || keys.length > MAX_AVATAR_KEYS) return undefined;
  return keys.every(isPersonKey) ? (keys as PersonKey[]) : undefined;
}

/** The message as the contract defines it, or `undefined` for anything else. */
export function parseAvatarsWanted(raw: Record<string, unknown>): AvatarsWantedMessage | undefined {
  const keys = parseAvatarKeys(raw["keys"]);
  return keys ? { type: "avatarsWanted", keys } : undefined;
}
