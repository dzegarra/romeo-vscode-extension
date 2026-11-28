// The contract between the extension host and the Sprint timeline's page (014, plan "Data" and
// "Messages"). The model types live in `core/timeline/types.ts` (pure data, shared with the host's
// view model); they are re-exported here so the page imports everything from one place. The host
// validates every page message.

export type {
  Axis,
  AxisDay,
  Footer,
  IterationChoice,
  Mark,
  RefInfo,
  RowAction,
  RowLabel,
  Section,
  SideInfo,
  Span,
  TimelineModel,
  TimelineRow,
  TimelineView,
} from "../core/timeline/types";

import {
  LABEL_WIDTH_LIMIT,
  MIN_LABEL_WIDTH,
} from "../core/timeline/labelWidth";
import type { TimelineModel, TimelineRow } from "../core/timeline/types";

export type SectionId = "inProgress" | "done" | "waiting";
export const SECTION_IDS: readonly SectionId[] = [
  "inProgress",
  "done",
  "waiting",
];

/** The view options the page sets (the `ado.timeline.*` settings), by closed name. */
export type TimelineOption =
  | { name: "completionColour"; value: "success" | "process" }
  | { name: "zoom"; value: number }
  | { name: "density"; value: "normal" | "compact" }
  | { name: "groupCompleted"; value: boolean }
  | { name: "eventsAlwaysVisible"; value: boolean }
  | { name: "showWeekends"; value: boolean }
  | { name: "dimCompleted"; value: boolean }
  | { name: "zoomModifier"; value: "ctrl" | "shift" };

export type TimelineOptionName = TimelineOption["name"];

/** Host → page. `patch`: rows that changed (a history arrived), matched by id. */
export type TimelineHostMessage =
  | { type: "model"; model: TimelineModel }
  | { type: "patch"; rows: TimelineRow[] };

/** Page → host. */
export type TimelineMessage =
  | { type: "ready" }
  | { type: "expand"; ids: string[] }
  | { type: "hoverPr"; key: string }
  | { type: "openItem"; id: number }
  | { type: "openPr"; key: string }
  | { type: "createPr"; taskId: number }
  | { type: "checkout"; key: string }
  | { type: "refresh" }
  | { type: "setOption"; option: TimelineOption }
  | { type: "chooseIterations"; ids: string[] }
  | { type: "fold"; section: SectionId }
  /** Fold (or unfold) these sections at once: the corner's fold / unfold one level. */
  | { type: "setFolds"; sections: SectionId[]; folded: boolean }
  | { type: "setLabelWidth"; width: number };

/** Ids and keys are at most this long; lists at most `MAX_LIST` long. */
export const MAX_ID = 64;
export const MAX_LIST = 200;
const MIN_ZOOM = 50;
const MAX_ZOOM = 1000;

const isKey = (v: unknown): v is string =>
  typeof v === "string" && v !== "" && v.length <= MAX_ID;
const isNumId = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v > 0;
const isKeyList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length <= MAX_LIST && v.every(isKey);

function parseOption(raw: unknown): TimelineOption | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const o = raw as Record<string, unknown>;
  const v = o["value"];
  switch (o["name"]) {
    case "completionColour":
      return v === "success" || v === "process"
        ? { name: "completionColour", value: v }
        : undefined;
    case "density":
      return v === "normal" || v === "compact"
        ? { name: "density", value: v }
        : undefined;
    case "zoomModifier":
      return v === "ctrl" || v === "shift"
        ? { name: "zoomModifier", value: v }
        : undefined;
    case "zoom":
      return typeof v === "number" &&
        Number.isFinite(v) &&
        v >= MIN_ZOOM &&
        v <= MAX_ZOOM
        ? { name: "zoom", value: Math.round(v) }
        : undefined;
    case "groupCompleted":
    case "eventsAlwaysVisible":
    case "showWeekends":
    case "dimCompleted":
      return typeof v === "boolean" ? { name: o["name"], value: v } : undefined;
    default:
      return undefined;
  }
}

/** The message as the contract defines it, or `undefined` for anything else. */
export function parseTimelineMessage(
  raw: unknown,
): TimelineMessage | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const o = raw as Record<string, unknown>;
  switch (o["type"]) {
    case "ready":
    case "refresh":
      return { type: o["type"] };
    case "expand":
      return isKeyList(o["ids"])
        ? { type: "expand", ids: o["ids"] }
        : undefined;
    case "chooseIterations":
      return isKeyList(o["ids"])
        ? { type: "chooseIterations", ids: o["ids"] }
        : undefined;
    case "hoverPr":
    case "openPr":
    case "checkout":
      return isKey(o["key"]) ? { type: o["type"], key: o["key"] } : undefined;
    case "openItem":
      return isNumId(o["id"]) ? { type: "openItem", id: o["id"] } : undefined;
    case "createPr":
      return isNumId(o["taskId"])
        ? { type: "createPr", taskId: o["taskId"] }
        : undefined;
    case "setOption": {
      const option = parseOption(o["option"]);
      return option ? { type: "setOption", option } : undefined;
    }
    case "fold": {
      const section = SECTION_IDS.find((s) => s === o["section"]);
      return section ? { type: "fold", section } : undefined;
    }
    case "setFolds": {
      const list = o["sections"];
      if (
        !Array.isArray(list) ||
        list.length > SECTION_IDS.length ||
        typeof o["folded"] !== "boolean"
      )
        return undefined;
      const sections = SECTION_IDS.filter((s) => list.includes(s));
      return sections.length === list.length
        ? { type: "setFolds", sections, folded: o["folded"] }
        : undefined;
    }
    case "setLabelWidth": {
      const w = o["width"];
      return typeof w === "number" &&
        Number.isFinite(w) &&
        w >= MIN_LABEL_WIDTH &&
        w <= LABEL_WIDTH_LIMIT
        ? { type: "setLabelWidth", width: Math.round(w) }
        : undefined;
    }
    default:
      return undefined;
  }
}
