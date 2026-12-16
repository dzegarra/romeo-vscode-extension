// The contract between the extension host and the Glossary page (030, plan "Messages"). The model
// types live in `core/glossary/model.ts`; they are re-exported here so the page imports everything
// from one place. The host validates every page message.

export type {
  GlossaryField,
  GlossaryModel,
  GlossaryType,
  LevelGroup,
  Section,
} from "../core/glossary/model";

import type { PageMeasureMessage, PageModelMessage } from "./protocol.ts";

/** Host → page. `model` is the whole model, sent on each section update. */
export type GlossaryHostMessage =
  | PageModelMessage // the whole model (037: the page channel)
  | PageMeasureMessage
  | { type: "copied"; text: string }
  | { type: "connection"; signedIn: boolean; project?: string };

/** Page → host. */
export type GlossaryMessage =
  | { type: "ready" }
  | { type: "loadType"; name: string }
  | { type: "loadAllTypes" }
  | { type: "copy"; text: string }
  | { type: "refresh" }
  | { type: "signIn" }
  | { type: "chooseProject" };

/** Names and copied text are at most this long. */
export const MAX_NAME = 256;
export const MAX_TEXT = 100_000;

const isName = (v: unknown): v is string =>
  typeof v === "string" && v.trim() !== "" && v.length <= MAX_NAME;

/** The message as the contract defines it, or `undefined` for anything else. */
export function parseGlossaryMessage(raw: unknown): GlossaryMessage | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const o = raw as Record<string, unknown>;
  switch (o["type"]) {
    case "ready":
    case "loadAllTypes":
    case "refresh":
    case "signIn":
    case "chooseProject":
      return { type: o["type"] };
    case "loadType":
      return isName(o["name"]) ? { type: "loadType", name: o["name"] } : undefined;
    case "copy": {
      const text = o["text"];
      return typeof text === "string" && text !== "" && text.length <= MAX_TEXT
        ? { type: "copy", text }
        : undefined;
    }
    default:
      return undefined;
  }
}
