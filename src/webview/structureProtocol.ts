// The contract between the extension host and the project-structure page (049, plan "Messages").
// The model types live in `core/structure/model.ts`; they are re-exported here so the page imports
// everything from one place. The host validates every page message.

export type { StructureModel } from "../core/structure/model";

import type { PageMeasureMessage, PageModelMessage } from "./protocol.ts";

export type StructureLinkTarget =
  | "projectIterations"
  | "projectAreas"
  | "teamIterations"
  | "teamAreas";

/** Host → page. `model` is the whole model (037: the page channel). */
export type StructureHostMessage =
  | PageModelMessage
  | PageMeasureMessage
  | { type: "refreshing"; on: boolean }
  | { type: "connection"; signedIn: boolean; project?: string }
  /** The setting `romeo-azdo.structure.teamColours` (FR-018); sent with every update. */
  | { type: "settings"; teamColours: boolean };

/** Page → host. */
export type StructureMessage =
  | { type: "ready" }
  | { type: "refresh" }
  | { type: "openLink"; target: StructureLinkTarget; teamId?: string };

/** A team id is at most this long. */
export const MAX_ID = 256;

const TARGETS: readonly StructureLinkTarget[] = [
  "projectIterations",
  "projectAreas",
  "teamIterations",
  "teamAreas",
];

const isId = (v: unknown): v is string =>
  typeof v === "string" && v.trim() !== "" && v.length <= MAX_ID;

/** The message as the contract defines it, or `undefined` for anything else. */
export function parseStructureMessage(raw: unknown): StructureMessage | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const o = raw as Record<string, unknown>;
  switch (o["type"]) {
    case "ready":
    case "refresh":
      return { type: o["type"] };
    case "openLink": {
      const target = TARGETS.find((t) => t === o["target"]);
      if (!target) return undefined;
      if (target.startsWith("team")) {
        return isId(o["teamId"]) ? { type: "openLink", target, teamId: o["teamId"] } : undefined;
      }
      return { type: "openLink", target };
    }
    default:
      return undefined;
  }
}
