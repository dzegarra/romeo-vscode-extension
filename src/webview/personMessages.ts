// The person messages shared by the three pages (018 FR-011): the page asks for the card of a
// person when a PersonCard opens, the host answers from what it already holds. And the page asks
// the host to copy an email (the webview has no clipboard of its own). Defined once.

import type { PersonCardModel } from "../core/cards/person";

export const MAX_PERSON_KEY = 512;
export const MAX_PERSON_NAME = 200;
export const MAX_EMAIL = 320;

/** Page → host. */
export interface PersonWantedMessage {
  type: "personWanted";
  key: string;
  name: string;
}

/** Page → host. */
export interface CopyEmailMessage {
  type: "copyEmail";
  email: string;
}

/** Host → page. */
export interface PersonHostMessage {
  type: "person";
  key: string;
  card: PersonCardModel;
}

const text = (v: unknown, max: number): v is string =>
  typeof v === "string" && v.trim().length > 0 && v.length <= max;

export function parsePersonWanted(raw: Record<string, unknown>): PersonWantedMessage | undefined {
  return text(raw["key"], MAX_PERSON_KEY) && text(raw["name"], MAX_PERSON_NAME)
    ? { type: "personWanted", key: raw["key"], name: raw["name"] }
    : undefined;
}

export function parseCopyEmail(raw: Record<string, unknown>): CopyEmailMessage | undefined {
  return text(raw["email"], MAX_EMAIL) ? { type: "copyEmail", email: raw["email"] } : undefined;
}
