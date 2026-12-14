import type {
  CapacityDiff,
  CapacityPerson,
  SharedEdits as CoreSharedEdits,
  TeamSprintRead,
} from "../core/planner/people/memberEdits";
import type { SharedBase, WriteKey } from "../core/planner/people/sharedWrite";
import type {
  JoinEdit,
  LeaveEdit,
  OutsideCard,
  SprintParticipation,
} from "../core/planner/people/participation";
// oxlint-disable unicorn/no-thenable -- `then` is the name of the dependency end (034)
// The contract between the extension host and the Release planner's page (032, plan "Data" and
// "Messages"). Self-contained: the page cannot import vscode, and the model is plain data. The host
// validates every page message.

import type { TeamPalette } from "../core/cards/teamColors.ts";
import type { PageMeasureMessage, PageModelMessage } from "./protocol.ts";
import type { KindOffer, LinkKind } from "../core/planner/linkEdits.ts";
import type { SprintOverlap } from "../core/planner/cadences.ts";
import type { SyncItem } from "../core/planner/sync.ts";
import type { Availability } from "../core/planner/people/availability.ts";
import type { LoadItem } from "../core/planner/people/load.ts";
import {
  readCapacitySettings,
  type CapacityMode,
  type Conversion,
  type ProjectCapacity,
  type ActivityRule,
  type ActivityRuleSource,
} from "../core/planner/people/settings.ts";
import type { CapacityUnits } from "../core/planner/people/units.ts";

/** A calendar day as a whole number (days since an epoch fixed by the host). */
export type Day = number;

export type Release = { kind: "node"; path: string } | { kind: "range"; start: Day; end: Day };

export type TeamSprint = {
  team: string;
  path: string;
  name: string;
  start: Day;
  end: Day;
  projected?: true;
};

export type CadenceSprint = {
  name: string;
  start: Day;
  end: Day;
  projected?: true;
  /** Each team's own sprint name, when the teams' names differ and `name` is the merged one. */
  teamNames?: Record<string, string>;
  /** Each team's own sprint iteration path, by team (what capacity is matched by). */
  teamPaths?: Record<string, string>;
};

/** Teams with the same sprint dates share a cadence (names merged per 022). */
export type Cadence = { key: string; teams: string[]; sprints: CadenceSprint[] };

export type Level = { id: string; name: string; rank: number; types: string[] };

/** `portfolio`: the levels above the requirement level, for Options > Levels. */
export type Levels = { requirement: Level; card?: Level; group?: Level; portfolio: Level[] };

/** From the state category: Proposed, InProgress, Resolved and Completed. */
export type PlanTone = "new" | "committed" | "done";

/** The state category of an item, for its badge (Resolved and Completed are both `Completed`). */
export type PlanCategory = "Proposed" | "InProgress" | "Completed" | "Unknown";

/** The colour and icon of a work item type (the process's own), by type name. */
export type PlanType = { name: string; color: string; icon: string };

export type PlanBadgeName = "late" | "same" | "sprint";

export type PlanItem = {
  id: number;
  rev: number;
  title: string;
  /** The process's name of the type (a key of `PlanSnapshot.types`). */
  type: string;
  category: PlanCategory;
  level: "group" | "card" | "requirement" | "bug";
  lane?: string;
  span?: [Day, Day];
  iterationPath: string;
  tone: PlanTone;
  effort?: number;
  parentId?: number;
  /** Who it is assigned to (035): the identity key the capacity reads use, and the name. */
  assignee?: { key: string; name: string };
  badges: PlanBadgeName[];
  /** Links to other items of the plan, read fresh with every load (FR-015); left out when none. */
  predecessorIds?: number[];
  successorIds?: number[];
  relatedIds?: number[];
};

export type DropTarget = { lane: string; sprint?: TeamSprint; refused?: string };

/** A parent swap line (033/FR-007): `old`/`new` hold the parent ids as text; Undo resolves the relation index fresh. */
export type RelationChange = { rel: string; oldParent?: number; newParent: number };

export type ChangeLine = {
  id: number;
  field: string;
  old: string;
  new: string;
  rev: number;
  relation?: RelationChange;
  /** A link edit (034): what the write removed and added on the item `id`; Undo plans the opposite on a fresh read. */
  link?: { removed?: LinkKind; added?: LinkKind };
  /** An assignee change (035/FR-015): the identities (sign-in name or display name) before and after; none: unassigned. */
  assign?: { from?: string; to?: string };
  /** An estimate edit (035/FR-016): `field` is the estimate field; none: no value. */
  estimate?: { from?: number; to?: number };
  /**
   * A Team Sprint capacity write (045/FR-013): one person in one team sprint, with `id: 0`, `rev: 0` (no revision).
   * `team` and `person` are ids; the names are for the panel. Undo writes `before` back if the capacity still is `after`.
   */
  capacity?: {
    team: string;
    sprintId: string;
    sprintName: string;
    person: string;
    teamName?: string;
    personName?: string;
    before: CapacityValue;
    after: CapacityValue;
  };
};

/** A person's activities (hours per day) and days off in one Team Sprint capacity. */
export type CapacityValue = {
  activities: Record<string, number>;
  daysOff: { start: string; end: string }[];
};

export type ChangeGroup = {
  id: string;
  at: number;
  title: string;
  lines: ChangeLine[];
  state: "applied" | "partly" | "undone";
  error?: string;
};

/** What the host asks the person to confirm before it moves an item with side effects (FR-013). */
export type MoveDialogData = {
  itemId: number;
  title: string;
  lines: { label: string; text: string; tone: "plain" | "warn" }[];
  /** A Feature shift (033/FR-005): the items that stay, with the reason; the lines hold one per moved item or Task. */
  staying?: { id: number; why: string }[];
};

/** A Feature or Epic whose dates differ from its PBIs', as the Sync dates list shows it (`SyncItem` without the writes). */
export type SyncRow = Pick<SyncItem, "id" | "type" | "title" | "text">;

/** The options panel choices (kept, PLANNER-185), by closed name. */
export type PlannerOption =
  | { name: "levels"; value: { cardId: string; groupId: string | null } }
  | { name: "colourByEpic"; value: boolean }
  | { name: "hideTitlePrefixes"; value: boolean }
  | { name: "refreshOnReturn"; value: boolean }
  /** The dotted Related lines between drawn cards (034, off by default). */
  | { name: "genericLinks"; value: boolean }
  /** The Capacity planner's grouping (035/FR-001): By team or By person. */
  | { name: "grouping"; value: "team" | "person" }
  /** Folded groups and people of the Capacity planner (051). */
  | { name: "foldedActivities"; value: string[] }
  | { name: "foldedPeople"; value: string[] };

export type PlannerOptionName = PlannerOption["name"];

export type PlanSnapshot = {
  release?: Release;
  levels: Levels;
  cadences: Cadence[];
  /** Sprints of a team that overlap (046/FR-007); left out when none. */
  overlaps?: SprintOverlap[];
  items: PlanItem[];
  /** Colour and icon of the types of `items`. */
  types?: PlanType[];
};

/** The options the host keeps (PLANNER-185), as the page shows them; `levels` is left out until chosen. */
export type PlanOptionValues = {
  levels?: { cardId: string; groupId: string | null };
  colourByEpic: boolean;
  hideTitlePrefixes: boolean;
  refreshOnReturn: boolean;
  /** Draw the Related lines (034 FR-001). */
  genericLinks: boolean;
  /** The Capacity planner's grouping (035); the default is By team. */
  grouping?: "team" | "person";
  /** Folded activity groups and people of the Capacity planner (051). */
  foldedActivities?: string[];
  foldedPeople?: string[];
};

/** One item of a load: a Task (Task hours) or a PBI (PBI estimates), in its team and sprint (035/FR-007). */
export type CapacityLoad = { team: string; sprint: string; item: LoadItem };

const RULE_SOURCES: readonly ActivityRuleSource[] = ["tag", "tagPrefix", "area", "field", "title"];

/**
 * What People and the drawer draw (035/FR-023). No `mode`: the capacity features are off and the lists are empty.
 * `velocity` is the team's average of its last past sprints; `activities` the allowed values of the activity field.
 */
export type CapacityData = {
  mode?: CapacityMode;
  conversion?: Conversion;
  /** The project's units (048), resolved on the host; none: hours and the estimate's defaults. */
  units?: CapacityUnits;
  availability: Availability[];
  loads: CapacityLoad[];
  /** One entry per team of the conversion by velocity; no `value`: the team has no velocity yet (FR-005). */
  velocity: { team: string; value?: number }[];
  activities: string[];
  /** The activity (an Activity) the rules give each requirement and bug, by item id; none: no rule matched (035/FR-011). */
  itemActivities?: Record<string, string>;
  /** How many requirements and bugs no rule gave an activity. */
  unmatched?: number;
  /** Display names of the people of the Capacity pages, by person key (a person with none shows the key). */
  people?: { key: string; name: string; signIn?: string; photo?: string }[];
  /** `romeo-azdo.planner.activityCapacity` (045/FR-022); none: `total`. */
  activityCapacity?: "perActivity";
  /** The process has the Activity and Remaining Work roles: Task hours can be chosen (FR-009). */
  taskHoursAvailable?: boolean;
  /** The requirement level's own name for its work items, as the page says it (never "PBI"). */
  requirementType?: string;
  /** The settings of the project as saved (the Capacity dialog's start), and its key `organization/project`. */
  settings?: ProjectCapacity;
  projectKey?: string;
  /** Who takes part in each team sprint read, and who could (045/FR-004): the people popup. Person keys. */
  participation?: SprintParticipation[];
  /** Work items assigned outside, by item id (045/FR-019): the card's mark; `assignedOutside` is their count. */
  outside?: Record<string, OutsideCard>;
  assignedOutside?: number;
  /** The project's numeric fields the estimate can come from: the Effort role's (`role`) first, then the one chosen, then the rest (048). */
  estimateFields?: { ref: string; name: string; role?: boolean }[];
};

// ---- Shared capacity (045): the screen's data, the edits, the Apply preview and its result.

/** The edits of the Shared capacity screen that Apply turns into writes (045 plan, Data). */
export type SharedEdits = CoreSharedEdits;

/** A team sprint of the release as the screen needs it; `leftOut`: it cannot be written. */
export type SharedSprint = {
  teamId: string;
  teamName: string;
  sprintId: string;
  name: string;
  start: Day;
  end: Day;
  workingDays: string[];
  leftOut?: "noDates" | "projected" | "noSprint";
};

/** What the Shared capacity screen draws (045 plan, Messages). */
export type SharedData = {
  /** Team Sprint capacities of the release's sprints (held reads). */
  capacities: TeamSprintRead[];
  sprints: SharedSprint[];
  teamDaysOff: { teamId: string; sprintId: string; days: { start: string; end: string }[] }[];
  /** The planner teams' members: team id → person keys (FR-004, FR-020); none: the people with an entry only. */
  members?: Record<string, string[]>;
  /** Display names by person key, from the team members and the capacity reads: the people the planner has no name for. */
  names?: Record<string, string>;
  /** The project's units (048): the labels of the screen. */
  units?: CapacityUnits;
  /** Hours per day of the dashed target line (045/FR-021). */
  dailyTarget: number;
  /** The key that repeats a step on the same day of the other sprints (045/FR-021). */
  repeatModifier: "ctrl" | "alt" | "shift";
};

/** The preview of Apply: what would be written, what is left out, how many are up to date. */
export type ApplyPreview = {
  diffs: CapacityDiff[];
  leftOut: CapacityDiff[];
  upToDate: number;
  /** Typed days-off parts beyond a team's last sprint: not written, named (FR-010). */
  daysOffBeyond?: { personId: string; teamId: string; range: { start: string; end: string } }[];
};

/** The result of a confirmed Apply. */
export type ApplyResult = {
  written: CapacityDiff[];
  conflicts: CapacityDiff[];
  failed: { diff: CapacityDiff; message: string }[];
  /** Refused for lack of team write permission. */
  forbidden: CapacityDiff[];
};

/** The plan the page draws (037: the page channel's `model`, whole). */
export interface PlannerModel {
  /** The one team palette: the team badges of the axes and lanes read it. */
  teamPalette?: TeamPalette;
  plan: PlanSnapshot;
  footer?: string;
  /** The release in words, for the header: a node's name, or the dates of a range. */
  releaseLabel?: string;
  options?: PlanOptionValues;
  /** The teams left out of the plan and why (PLANNER-191): drawn as lanes that were not read. */
  unread?: { team: string; reason: string }[];
  /** Epic id (as text) to the colour the user chose. */
  epicColours?: Record<string, string>;
  /** The setting `dateFields` names a field: the page may show the Sync dates bar. */
  dateFields?: boolean;
  /** Lines "<Type> has no <field>" for the types that lack the field `dateFields` names (033 T012). */
  dateFieldProblems?: string[];
}

/** Host → page. */
export type PlannerHostMessage =
  | PageModelMessage // the plan, whole (`model` is a `PlannerModel`)
  | PageMeasureMessage
  /** Sync dates (033 FR-004): the Features and Epics whose dates differ, sent with each plan; `changed` when the list differs from the one confirmed. */
  | { type: "dateMismatches"; features: number; epics: number; items: SyncRow[]; changed?: true }
  | { type: "loading"; loading: boolean }
  | { type: "pending"; ids: number[] }
  | { type: "writeProgress"; group: string; done: number; total: number }
  | { type: "changes"; groups: ChangeGroup[] }
  /** A move waits for `confirmMove` or `cancelMove`; `null` closes the dialog. */
  | { type: "moveDialog"; dialog: MoveDialogData | null }
  | { type: "lockState"; locked: boolean; remainingMinutes?: number }
  /** The link card of a drawn link (034): the kinds of the pair; `null` closes it. */
  | { type: "linkOffers"; from: number; to: number; offers: KindOffer[] | null }
  /** People or the drawer is shown (035/FR-023): the capacity reads. */
  | ({ type: "capacity" } & CapacityData)
  /** The capacity read is running (true) or over (false): the Capacity planner's footer shows its busy state. */
  | { type: "capacityLoading"; loading: boolean }
  /** The answer to `capacitySettings`: saved, or refused with the reason the page shows. */
  | { type: "capacitySettingsResult"; ok: boolean; reason?: string }
  /** The answer to `ruleValues` (035/FR-020): the known values of the source (of the field), or why they could not be read. */
  | {
      type: "ruleValues";
      source: ActivityRuleSource;
      field?: string;
      values?: string[];
      error?: string;
    }
  /** The answer to `activityUnmatched`: how many requirements and bugs the draft rules give no activity; none: not known. */
  | { type: "activityUnmatched"; seq: number; unmatched?: number }
  /** The answer to `sharedNeeded` (045). */
  | ({ type: "sharedData" } & SharedData)
  /** The answer to `applyShared`: the preview to confirm; `error` when it could not be built. */
  | ({ type: "applyPreview" } & ApplyPreview)
  /** One diff of `confirmApply` is settled (written or not): the dialog ticks its line. */
  | { type: "applyProgress"; teamId: string; sprintId: string; personId: string }
  | ({ type: "applyResult" } & ApplyResult)
  /**
   * The answer to `writeShared` (051/FR-010, FR-011): per key `person|teamId|sprintId` what was written, what
   * changed in Azure DevOps meanwhile (the values read) and what failed; `capacities` are the touched ones as held.
   */
  | {
      type: "sharedWritten";
      seq: number;
      written: WriteKey[];
      conflicts: { key: WriteKey; now: CapacityPerson }[];
      failed: { key: WriteKey; message: string }[];
      capacities: TeamSprintRead[];
    }
  /** The Capacity planner asks to see the Changes log (045): the Release planner opens it. */
  | { type: "showChanges" }
  | { type: "error"; message: string };

/** Page → host. */
export type PlannerMessage =
  | { type: "ready" }
  | { type: "chooseRelease" }
  | { type: "refresh" }
  | { type: "setOptions"; options: PlannerOption[] }
  | { type: "lock" }
  | { type: "unlock" }
  | { type: "drop"; id: number; lane: string; day: Day }
  | { type: "dropFeature"; featureId: number; lane: string; grabDay: Day; day: Day }
  | { type: "dropOnFeature"; ids: number[]; featureId: number; lane: string }
  /** Several picked cards dropped on a day (033/FR-010): each goes to the sprint of its own team. */
  | { type: "dropSeveral"; ids: number[]; day: Day }
  /**
   * Cards given to a person and/or a sprint (035/FR-015): `person` is the sign-in name or display name to write,
   * `sprint` the iteration path. The host answers `moveDialog`; `assignWrite` confirms it (`cancelMove` cancels).
   */
  | { type: "assignDrop"; ids: number[]; person?: string; sprint?: string }
  | { type: "assignWrite" }
  /** The estimate of a card edited (035/FR-016): `null` empties it. Written at once, no dialog. */
  | { type: "estimateWrite"; id: number; value: number | null }
  /** A link drawn from a card to another (034): the host answers `linkOffers`. */
  | { type: "linkDrop"; from: number; to: number }
  /** The kind picked on the link card. */
  | { type: "linkWrite"; link: LinkKind }
  | { type: "cancelLink" }
  | { type: "confirmMove" }
  | { type: "cancelMove" }
  | { type: "syncDates" }
  | { type: "confirmSync" }
  | { type: "cancelSync" }
  | { type: "undo"; group: string }
  | { type: "setEpicColour"; id: number; colour: string }
  | { type: "openItem"; id: number }
  /** People or the capacity drawer is shown (or not): the host reads the capacity only while it is (035/FR-023). */
  | { type: "capacityNeeded"; visible: boolean }
  /** The Shared capacity screen is open (045): the host sends `sharedData`. */
  | { type: "sharedNeeded" }
  /** Apply (045/FR-011): the host reads fresh and answers `applyPreview`; nothing is written. */
  | { type: "applyShared"; edits: SharedEdits }
  /** A write of the screen (051/FR-010): lock-gated; answered with `sharedWritten`. `base` is what the screen held. */
  | { type: "writeShared"; seq: number; edits: SharedEdits; base: SharedBase }
  /** The preview was confirmed / cancelled. Not a plan write: no lock (these are not work item writes). */
  | { type: "confirmApply" }
  | { type: "cancelApply" }
  /** The capacity dialog saves the settings of the project (035/FR-005); the host answers `capacitySettingsResult`. */
  | { type: "capacitySettings"; value: ProjectCapacity }
  /** An activity rule of this source is being edited: the host reads its known values (035/FR-020); `field` for a Field rule. */
  | { type: "ruleValues"; source: ActivityRuleSource; field?: string }
  /** The activity rules being edited (not saved): the host counts the items they give no activity (035/FR-011). */
  | { type: "activityUnmatched"; seq: number; rules: ActivityRule[] }
  /** The Release planner's button: the host opens the Capacity planner beside it (035). */
  | { type: "openCapacityPlanner" }
  /** The Apply dialog's "Open Changes": the host shows the Release planner with its Changes log open. */
  | { type: "openChanges" }
  /** The No activity group's action: the host opens the team's Capacity page of the sprint (iteration path or name) in the browser. */
  | { type: "openCapacityPage"; team: string; sprint: string }
  /** A link to a section of our guide (people-and-capacity.md), by anchor; the host opens it. */
  | { type: "openGuide"; anchor: string };

/** Ids and keys are at most this long; lists at most `MAX_LIST` long. */
export const MAX_ID = 64;
export const MAX_LIST = 200;
/**
 * A period's hours a day are the person's total across their teams (045), so more than 24 is data as read
 * (10 h in each of three teams is 30): only a bound against nonsense.
 */
const MAX_PERIOD_HOURS = 1000;
const MAX_COLOUR = 32;
const MAX_DAY = 1_000_000;

const isKey = (v: unknown): v is string => typeof v === "string" && v !== "" && v.length <= MAX_ID;
/** A list of at most 500 keys (051 fold storage). */
const isKeyList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length <= 500 && v.every(isKey);
const isId = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;
const isDay = (v: unknown): v is Day =>
  typeof v === "number" && Number.isInteger(v) && v >= -MAX_DAY && v <= MAX_DAY;

function parseOption(raw: unknown): PlannerOption | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const o = raw as Record<string, unknown>;
  const v = o["value"];
  switch (o["name"]) {
    case "levels": {
      if (typeof v !== "object" || v === null) return undefined;
      const l = v as Record<string, unknown>;
      const groupId = l["groupId"];
      return isKey(l["cardId"]) && (groupId === null || isKey(groupId))
        ? { name: "levels", value: { cardId: l["cardId"], groupId } }
        : undefined;
    }
    case "colourByEpic":
    case "hideTitlePrefixes":
    case "refreshOnReturn":
    case "genericLinks":
      return typeof v === "boolean" ? { name: o["name"], value: v } : undefined;
    case "grouping":
      return v === "team" || v === "person" ? { name: "grouping", value: v } : undefined;
    case "foldedActivities":
    case "foldedPeople":
      return isKeyList(v) ? { name: o["name"], value: v } : undefined;
    default:
      return undefined;
  }
}

/** A link as `linkEdits.ts` defines it: its kind and two different ids, nothing else. */
function parseLink(raw: unknown): LinkKind | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const l = raw as Record<string, unknown>;
  const pair = (x: unknown, y: unknown): boolean => isId(x) && isId(y) && x !== y;
  switch (l["kind"]) {
    case "dependency":
      return pair(l["first"], l["then"])
        ? { kind: "dependency", first: l["first"] as number, then: l["then"] as number }
        : undefined;
    case "related":
      return pair(l["a"], l["b"])
        ? { kind: "related", a: l["a"] as number, b: l["b"] as number }
        : undefined;
    case "duplicate":
      return pair(l["duplicate"], l["of"])
        ? { kind: "duplicate", duplicate: l["duplicate"] as number, of: l["of"] as number }
        : undefined;
    default:
      return undefined;
  }
}

/** The message as the contract defines it, or `undefined` for anything else. */
export function parsePlannerMessage(raw: unknown): PlannerMessage | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const o = raw as Record<string, unknown>;
  switch (o["type"]) {
    case "ready":
    case "chooseRelease":
    case "refresh":
    case "lock":
    case "unlock":
    case "confirmMove":
    case "cancelMove":
    case "cancelLink":
    case "syncDates":
    case "confirmSync":
    case "cancelSync":
      return { type: o["type"] };
    case "setOptions": {
      const list = o["options"];
      if (!Array.isArray(list) || list.length > MAX_LIST) return undefined;
      const options: PlannerOption[] = [];
      for (const item of list) {
        const option = parseOption(item);
        if (!option) return undefined;
        options.push(option);
      }
      return { type: "setOptions", options };
    }
    case "drop":
      return isId(o["id"]) && isKey(o["lane"]) && isDay(o["day"])
        ? { type: "drop", id: o["id"], lane: o["lane"], day: o["day"] }
        : undefined;
    case "dropFeature":
      return isId(o["featureId"]) && isKey(o["lane"]) && isDay(o["grabDay"]) && isDay(o["day"])
        ? {
            type: "dropFeature",
            featureId: o["featureId"],
            lane: o["lane"],
            grabDay: o["grabDay"],
            day: o["day"],
          }
        : undefined;
    case "dropOnFeature": {
      const ids = o["ids"];
      return Array.isArray(ids) &&
        ids.length > 0 &&
        ids.length <= MAX_LIST &&
        ids.every(isId) &&
        isId(o["featureId"]) &&
        isKey(o["lane"])
        ? {
            type: "dropOnFeature",
            ids: [...new Set(ids as number[])],
            featureId: o["featureId"],
            lane: o["lane"],
          }
        : undefined;
    }
    case "dropSeveral": {
      const ids = o["ids"];
      return Array.isArray(ids) &&
        ids.length > 0 &&
        ids.length <= MAX_LIST &&
        ids.every(isId) &&
        isDay(o["day"])
        ? { type: "dropSeveral", ids: [...new Set(ids as number[])], day: o["day"] }
        : undefined;
    }
    case "assignDrop": {
      const ids = o["ids"];
      const person = o["person"];
      const sprint = o["sprint"];
      const text = (v: unknown): v is string =>
        typeof v === "string" && v.trim() !== "" && v.length <= 512;
      if (
        !Array.isArray(ids) ||
        ids.length === 0 ||
        ids.length > MAX_LIST ||
        !ids.every(isId) ||
        (person !== undefined && !text(person)) ||
        (sprint !== undefined && !text(sprint)) ||
        (person === undefined && sprint === undefined)
      )
        return undefined;
      return {
        type: "assignDrop",
        ids: [...new Set(ids as number[])],
        ...(person === undefined ? {} : { person: person as string }),
        ...(sprint === undefined ? {} : { sprint: sprint as string }),
      };
    }
    case "assignWrite":
      return { type: "assignWrite" };
    case "estimateWrite": {
      const value = o["value"];
      return isId(o["id"]) &&
        (value === null ||
          (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1_000_000))
        ? { type: "estimateWrite", id: o["id"], value }
        : undefined;
    }
    case "linkDrop":
      return isId(o["from"]) && isId(o["to"]) && o["from"] !== o["to"]
        ? { type: "linkDrop", from: o["from"], to: o["to"] }
        : undefined;
    case "linkWrite": {
      const link = parseLink(o["link"]);
      return link ? { type: "linkWrite", link } : undefined;
    }
    case "capacityNeeded":
      return typeof o["visible"] === "boolean"
        ? { type: "capacityNeeded", visible: o["visible"] }
        : undefined;
    case "openCapacityPlanner":
      return { type: "openCapacityPlanner" };
    case "openChanges":
      return { type: "openChanges" };
    case "openCapacityPage":
      return isKey(o["team"]) &&
        typeof o["sprint"] === "string" &&
        o["sprint"] !== "" &&
        o["sprint"].length <= 256
        ? { type: "openCapacityPage", team: o["team"], sprint: o["sprint"] }
        : undefined;
    case "openGuide":
      return isKey(o["anchor"]) ? { type: "openGuide", anchor: o["anchor"] } : undefined;
    case "ruleValues": {
      const source = RULE_SOURCES.find((x) => x === o["source"]);
      const field = o["field"];
      if (!source) return undefined;
      if (field === undefined) return { type: "ruleValues", source };
      return isKey(field) ? { type: "ruleValues", source, field } : undefined;
    }
    case "activityUnmatched": {
      const rules = o["rules"];
      const seq = o["seq"];
      if (typeof seq !== "number" || !Number.isSafeInteger(seq) || !Array.isArray(rules))
        return undefined;
      if (rules.length > MAX_LIST) return undefined;
      return {
        type: "activityUnmatched",
        seq,
        rules: readCapacitySettings({ k: { activityRules: rules } }, "k").activityRules,
      };
    }
    case "capacitySettings": {
      const v = o["value"];
      if (typeof v !== "object" || v === null || Array.isArray(v)) return undefined;
      const rules = (v as Record<string, unknown>)["activityRules"];
      if (Array.isArray(rules) && rules.length > MAX_LIST) return undefined;
      return {
        type: "capacitySettings",
        value: readCapacitySettings({ k: v }, "k"),
      };
    }
    case "sharedNeeded":
      return { type: "sharedNeeded" };
    case "applyShared": {
      const edits = readSharedEdits(o["edits"]);
      return typeof edits === "string" ? undefined : { type: "applyShared", edits };
    }
    case "writeShared": {
      const edits = readSharedEdits(o["edits"]);
      const base = readSharedBase(o["base"]);
      return isSeq(o["seq"]) && typeof edits !== "string" && typeof base !== "string"
        ? { type: "writeShared", seq: o["seq"], edits, base }
        : undefined;
    }
    case "confirmApply":
      return { type: "confirmApply" };
    case "cancelApply":
      return { type: "cancelApply" };
    case "undo":
      return isKey(o["group"]) ? { type: "undo", group: o["group"] } : undefined;
    case "setEpicColour": {
      const colour = o["colour"];
      return isId(o["id"]) &&
        typeof colour === "string" &&
        colour.length <= MAX_COLOUR &&
        /^[#\w(),.% -]*$/.test(colour)
        ? { type: "setEpicColour", id: o["id"], colour }
        : undefined;
    }
    case "openItem":
      return isId(o["id"]) ? { type: "openItem", id: o["id"] } : undefined;
    default:
      return undefined;
  }
}

const isIsoDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isSeq = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

/**
 * Why the page's `applyShared` or `writeShared` was refused, or undefined when it is not one or it is fine. The
 * panel answers with it, so the page does not wait for an answer that never comes.
 */
export function applySharedProblem(raw: unknown): string | undefined {
  if (!isRecord(raw) || (raw["type"] !== "applyShared" && raw["type"] !== "writeShared"))
    return undefined;
  const edits = readSharedEdits(raw["edits"]);
  if (typeof edits === "string") return edits;
  if (raw["type"] === "writeShared") {
    if (!isSeq(raw["seq"])) return "the write has no number";
    const base = readSharedBase(raw["base"]);
    if (typeof base === "string") return base;
  }
  return undefined;
}

/** The `base` of `writeShared`, checked: person → "teamId/sprintId" → their entry. A string says what is wrong. */
function readSharedBase(v: unknown): SharedBase | string {
  if (!isRecord(v)) return "the base is malformed";
  const out: SharedBase = {};
  const persons = Object.entries(v);
  if (persons.length > MAX_LIST)
    return `the base has ${persons.length} people (at most ${MAX_LIST})`;
  for (const [person, bySprint] of persons) {
    if (!isRecord(bySprint)) return `${person}: the base is not a map of sprints`;
    const sprints = Object.entries(bySprint);
    if (sprints.length > MAX_LIST) return `${person}: ${sprints.length} sprints in the base`;
    const sprintsOut: SharedBase[string] = {};
    for (const [k, p] of sprints) {
      if (!isRecord(p) || !isRecord(p["activities"]) || !Array.isArray(p["daysOff"]))
        return `${person}: the base of ${k} is malformed`;
      const activities: Record<string, number> = {};
      for (const [a, h] of Object.entries(p["activities"])) {
        if (typeof h !== "number" || !Number.isFinite(h) || h < 0 || h > MAX_PERIOD_HOURS)
          return `${person}: ${String(h)} h of "${a}" in the base of ${k}`;
        activities[a] = h;
      }
      if (p["daysOff"].length > MAX_LIST) return `${person}: too many days off in the base of ${k}`;
      const daysOff: { start: string; end: string }[] = [];
      for (const r of p["daysOff"]) {
        if (!isRecord(r) || !isIsoDate(r["start"]) || !isIsoDate(r["end"]))
          return `${person}: a days off range of the base has no dates`;
        daysOff.push({ start: r["start"], end: r["end"] });
      }
      sprintsOut[k] = { activities, daysOff };
    }
    out[person] = sprintsOut;
  }
  return out;
}

/** The edits of `applyShared`, checked; a string says what is wrong (the page is not trusted). */
function readSharedEdits(v: unknown): SharedEdits | string {
  if (!isRecord(v) || !isRecord(v["hours"]) || !isRecord(v["daysOff"]))
    return "the edits are malformed";
  const hours: SharedEdits["hours"] = {};
  for (const [person, bySprint] of Object.entries(v["hours"])) {
    if (!isRecord(bySprint)) return `${person}: the hours are not a map of sprints`;
    if (Object.keys(bySprint).length > MAX_LIST)
      return `${person}: ${Object.keys(bySprint).length} sprints (at most ${MAX_LIST})`;
    const out: Record<string, Record<string, number>> = {};
    for (const [sprint, list] of Object.entries(bySprint)) {
      if (!isRecord(list)) return `${person}: the hours of ${sprint} are not a list`;
      const activities: Record<string, number> = {};
      for (const [a, h] of Object.entries(list)) {
        if (typeof h !== "number" || !Number.isFinite(h) || h < 0 || h > MAX_PERIOD_HOURS)
          return `${person}: ${String(h)} h of "${a}" a day in ${sprint} (0 to ${MAX_PERIOD_HOURS} h)`;
        activities[a] = h;
      }
      out[sprint] = activities;
    }
    hours[person] = out;
  }
  const daysOff: SharedEdits["daysOff"] = {};
  for (const [person, list] of Object.entries(v["daysOff"])) {
    if (!Array.isArray(list)) return `${person}: the days off are not a list`;
    if (list.length > MAX_LIST)
      return `${person}: ${list.length} days off ranges (at most ${MAX_LIST})`;
    const out: { start: string; end: string }[] = [];
    for (const r of list) {
      if (!isRecord(r) || !isIsoDate(r["start"]) || !isIsoDate(r["end"]))
        return `${person}: a days off range has no dates`;
      out.push({ start: r["start"], end: r["end"] });
    }
    daysOff[person] = out;
  }
  const join: JoinEdit[] = [];
  for (const j of Array.isArray(v["join"]) ? v["join"] : []) {
    if (!isRecord(j) || !isKey(j["personId"]) || !isKey(j["teamId"]) || !isKey(j["fromSprintId"]))
      return `a join has no person, team or sprint (${JSON.stringify(j).slice(0, 120)})`;
    join.push({
      personId: j["personId"],
      teamId: j["teamId"],
      fromSprintId: j["fromSprintId"],
      onlyThis: j["onlyThis"] === true,
    });
  }
  const leave: LeaveEdit[] = [];
  for (const l of Array.isArray(v["leave"]) ? v["leave"] : []) {
    if (!isRecord(l) || !isKey(l["personId"]) || !isKey(l["teamId"]) || !isKey(l["fromSprintId"]))
      return `a leave has no person, team or sprint (${JSON.stringify(l).slice(0, 120)})`;
    leave.push({
      personId: l["personId"],
      teamId: l["teamId"],
      fromSprintId: l["fromSprintId"],
      ...(l["onlyThis"] === true ? { onlyThis: true } : {}),
    });
  }
  return { hours, daysOff, join, leave };
}
