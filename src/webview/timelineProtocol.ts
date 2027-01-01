// The contract between the extension host and the Sprint timeline's page (014, plan "Data" and
// "Messages"). The model types live in `core/timeline/types.ts` (pure data, shared with the host's
// view model); they are re-exported here so the page imports everything from one place. The host
// validates every page message.

export type { BranchLaneSpan, BranchLaneView } from "../core/branches/branchLane";
export type {
  Axis,
  AxisDay,
  Footer,
  DaysOffModel,
  IterationChoice,
  Mark,
  PeoplePicker,
  PersonSection,
  PickerPerson,
  PickerTeam,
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
  parseAvatarsWanted,
  type AvatarsHostMessage,
  type AvatarsWantedMessage,
} from "./avatarMessages";
import type { BranchLaneView } from "../core/branches/branchLane";
import type { FilterFieldsMessage, FilterFieldsRequest } from "../core/find/filterFields";
import type { MenuFlagsHostMessage } from "./menuFlagsMessage";
import type { Scope } from "../core/team/scope";
import { LABEL_WIDTH_LIMIT, MIN_LABEL_WIDTH } from "../core/timeline/labelWidth";
import type { PageMeasureMessage, PageModelMessage } from "./protocol.ts";
import type { TimelineRow } from "../core/timeline/types";

export type SectionId = "inProgress" | "done" | "waiting" | "reviewed";
export const SECTION_IDS: readonly SectionId[] = ["inProgress", "done", "waiting", "reviewed"];

/** The view options the page sets (the `romeo-azdo.timeline.*` settings), by closed name. */
export type TimelineOption =
  | { name: "completionColour"; value: "success" | "process" }
  | { name: "zoom"; value: number }
  | { name: "density"; value: "normal" | "compact" }
  | { name: "groupCompleted"; value: boolean }
  | { name: "eventsAlwaysVisible"; value: boolean }
  | { name: "showWeekends"; value: boolean }
  | { name: "showReviews"; value: boolean }
  | { name: "zoomModifier"; value: "ctrl" | "shift" };

export type TimelineOptionName = TimelineOption["name"];

/** Host → page. `rowsPatch`: rows that changed (a history arrived), matched by id. */
export type TimelineHostMessage =
  | PageModelMessage // the whole model (037: the page channel)
  | PageMeasureMessage
  | { type: "rowsPatch"; rows: TimelineRow[] }
  /** The lanes of the watched branches under the work rows (024); none: no lane. */
  | { type: "branchLanes"; lanes: BranchLaneView[] }
  /** Open in Sprint timeline (017): scroll the item's row into view and flash it. */
  | { type: "reveal"; id: number }
  /** What More filters… offers (062); the added fields travel with the model. */
  | FilterFieldsMessage
  | MenuFlagsHostMessage
  | AvatarsHostMessage;

/** The id of a `reveal` message, or `undefined` for any other message or a malformed one. */
export function revealOf(data: unknown): number | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const o = data as Record<string, unknown>;
  const id = o["id"];
  return o["type"] === "reveal" && typeof id === "number" && Number.isInteger(id) && id > 0
    ? id
    : undefined;
}

/** Page → host. */
export type TimelineMessage =
  | { type: "ready" }
  | { type: "expand"; ids: string[] }
  | { type: "hoverPr"; key: string }
  | { type: "openItem"; id: number }
  | { type: "openPr"; key: string }
  | { type: "createPr"; taskId: number }
  | { type: "checkout"; key: string }
  | AvatarsWantedMessage
  /** More filters… (062): opened or Retry, and a field added or removed. */
  | FilterFieldsRequest
  | { type: "refresh" }
  | { type: "setOption"; option: TimelineOption }
  | { type: "chooseIterations"; ids: string[] }
  | { type: "fold"; section: SectionId }
  /** Fold (or unfold) these sections at once: the corner's fold / unfold one level. */
  | { type: "setFolds"; sections: SectionId[]; folded: boolean }
  | { type: "setLabelWidth"; width: number }
  /** Whole team (015): the scope, the people and teams chosen in the picker. */
  | { type: "setScope"; scope: Scope }
  | {
      type: "togglePerson";
      person: { id: string; name: string; uniqueName?: string };
    }
  | {
      type: "toggleTeam";
      team: { id: string; name: string; projectId: string };
    }
  | { type: "clearPeople" }
  /** The picker opened: the members of the offered teams are read now. */
  | { type: "openPeople" }
  | { type: "retryTeam" }
  /** Fold (or unfold) a person's section. */
  | { type: "foldPerson"; id: string }
  /** Fold (or unfold) one of another person's own sections (IN PROGRESS, DONE...). */
  | {
      type: "foldPersonSection";
      id: string;
      section: SectionId;
      folded: boolean;
    };

/** Ids and keys are at most this long; lists at most `MAX_LIST` long. */
export const MAX_ID = 64;
export const MAX_LIST = 200;
/** A person's or team's name, or a sign-in name, is at most this long. */
export const MAX_NAME = 256;
const MIN_ZOOM = 50;
const MAX_ZOOM = 1000;

const isKey = (v: unknown): v is string => typeof v === "string" && v !== "" && v.length <= MAX_ID;
const isNumId = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0;
const isKeyList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length <= MAX_LIST && v.every(isKey);

const isName = (v: unknown): v is string =>
  typeof v === "string" && v.trim() !== "" && v.length <= MAX_NAME;

function parsePerson(raw: unknown): { id: string; name: string; uniqueName?: string } | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const o = raw as Record<string, unknown>;
  const id = o["id"];
  const name = o["name"];
  if (!isKey(id) || !isName(name)) return undefined;
  const unique = o["uniqueName"];
  if (unique === undefined) return { id, name };
  return isName(unique) ? { id, name, uniqueName: unique } : undefined;
}

function parseTeam(raw: unknown): { id: string; name: string; projectId: string } | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const o = raw as Record<string, unknown>;
  const { id, name, projectId } = o;
  // A team of the setting without a project is shown ("unreadable") and must be removable.
  const project = projectId === "" || isKey(projectId) ? projectId : undefined;
  return isKey(id) && isName(name) && project !== undefined
    ? { id, name, projectId: project }
    : undefined;
}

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
      return v === "normal" || v === "compact" ? { name: "density", value: v } : undefined;
    case "zoomModifier":
      return v === "ctrl" || v === "shift" ? { name: "zoomModifier", value: v } : undefined;
    case "zoom":
      return typeof v === "number" && Number.isFinite(v) && v >= MIN_ZOOM && v <= MAX_ZOOM
        ? { name: "zoom", value: Math.round(v) }
        : undefined;
    case "groupCompleted":
    case "eventsAlwaysVisible":
    case "showWeekends":
    case "showReviews":
      return typeof v === "boolean" ? { name: o["name"], value: v } : undefined;
    default:
      return undefined;
  }
}

/** The message as the contract defines it, or `undefined` for anything else. */
export function parseTimelineMessage(raw: unknown): TimelineMessage | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const o = raw as Record<string, unknown>;
  switch (o["type"]) {
    case "ready":
    case "refresh":
    case "clearPeople":
    case "openPeople":
    case "retryTeam":
    case "filterFields":
      return { type: o["type"] };
    case "addFilterField":
    case "removeFilterField":
      return isName(o["ref"]) ? { type: o["type"], ref: o["ref"] } : undefined;
    case "avatarsWanted":
      return parseAvatarsWanted(o);
    case "setScope":
      return o["scope"] === "mine" || o["scope"] === "team"
        ? { type: "setScope", scope: o["scope"] }
        : undefined;
    case "togglePerson": {
      const person = parsePerson(o["person"]);
      return person ? { type: "togglePerson", person } : undefined;
    }
    case "toggleTeam": {
      const team = parseTeam(o["team"]);
      return team ? { type: "toggleTeam", team } : undefined;
    }
    case "foldPerson":
      return isKey(o["id"]) ? { type: "foldPerson", id: o["id"] } : undefined;
    case "foldPersonSection": {
      const section = SECTION_IDS.find((s) => s === o["section"]);
      return isKey(o["id"]) && section && typeof o["folded"] === "boolean"
        ? {
            type: "foldPersonSection",
            id: o["id"],
            section,
            folded: o["folded"],
          }
        : undefined;
    }
    case "expand":
      return isKeyList(o["ids"]) ? { type: "expand", ids: o["ids"] } : undefined;
    case "chooseIterations":
      return isKeyList(o["ids"]) ? { type: "chooseIterations", ids: o["ids"] } : undefined;
    case "hoverPr":
    case "openPr":
    case "checkout":
      return isKey(o["key"]) ? { type: o["type"], key: o["key"] } : undefined;
    case "openItem":
      return isNumId(o["id"]) ? { type: "openItem", id: o["id"] } : undefined;
    case "createPr":
      return isNumId(o["taskId"]) ? { type: "createPr", taskId: o["taskId"] } : undefined;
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
