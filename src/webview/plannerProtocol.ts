import type {
  CapacityPerson,
  SharedEdits as CoreSharedEdits,
  TeamSprintRead,
} from "../core/planner/people/memberEdits";
import type { PartCandidate } from "../core/planner/releaseFamily";
import type { PartChoice, ReleaseChoices, ReleaseFamily } from "../core/planner/releaseMove";
import type { TargetRow } from "../core/planner/releaseTargets";
import type { WorkingHours } from "../core/board/timeScale";
import type {
  DismissVerdict,
  SuggestionList,
  SuggestionLoad,
} from "../core/planner/suggestions/types";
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
import type { SprintContext, SprintDraft } from "../core/planner/sprintDrafts.ts";
import type { SprintWrite } from "../core/planner/sprintUndo.ts";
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
import type { FilterValues, PersonValue, TypesWith } from "../core/find/filters.ts";
import type {
  AddedField,
  FilterFieldsMessage,
  FilterFieldsRequest,
} from "../core/find/filterFields.ts";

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
  wholeRelease?: true;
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

/** The colour, icon and states of a work item type (the process's own), by type name. */
export type PlanType = {
  name: string;
  color: string;
  icon: string;
  /** In the order of the process's workflow (062/FR-005). */
  states?: { name: string; color: string }[];
};

export type PlanBadgeName = "late" | "same" | "sprint";

/** With the values the filters read (062): state name, tags and, later, added fields. */
export type PlanItem = FilterValues & {
  id: number;
  rev: number;
  title: string;
  /** The process's name of the type (a key of `PlanSnapshot.types`). */
  type: string;
  category: PlanCategory;
  level: "group" | "card" | "requirement" | "bug";
  lane?: string;
  span?: [Day, Day];
  /** On the release iteration of a release-long team: no order or dates come from it (060/FR-013). */
  wholeRelease?: true;
  /** Loaded only as a parent or a link end: not part of the planned scope. */
  outside?: true;
  iterationPath: string;
  tone: PlanTone;
  effort?: number;
  parentId?: number;
  /** Who it is assigned to (035): the identity key the capacity reads use, and the name. */
  /** `signIn` tells apart two people of one name; `photo`: the key of their photo (016). */
  assignee?: PersonValue & { photo?: string };
  badges: PlanBadgeName[];
  /** Links to other items of the plan, read fresh with every load (FR-015); left out when none. */
  predecessorIds?: number[];
  successorIds?: number[];
  relatedIds?: number[];
};

export type DropTarget = { lane: string; sprint?: TeamSprint; refused?: string };

/** A parent swap line (033/FR-007): `old`/`new` hold the parent ids as text; Undo resolves the relation index fresh. */
export type RelationChange = { rel: string; oldParent?: number; newParent: number };

/** Why Undo keeps a created copy: it has children, it was changed, or its type has no Removed state. */
export type CopyKept = "children" | "changed" | "noRemovedState";

export type ChangeLine = {
  id: number;
  field: string;
  old: string;
  new: string;
  rev: number;
  relation?: RelationChange;
  /** A link edit (034): what the write removed and added on the item `id`; Undo plans the opposite on a fresh read. */
  link?: { removed?: LinkKind; added?: LinkKind };
  /**
   * A copy this write created (041/FR-009): its type and the original's id; `rev` is that of the create. `kept`: why
   * Undo left it (041/FR-015).
   */
  created?: { type: string; from: number; kept?: CopyKept };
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
  /**
   * A write of a sprint creation (040/FR-012), with `id: 0`, `rev: 0`: an iteration created, or added to a team
   * (`team` is its id; `new` has its name). Its Undo is the sprint creator's.
   */
  sprint?: SprintWrite;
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

/**
 * The move or split dialog (041): what `planRelease` takes on the page, and the rows of the target picker.
 * `changed`: a fresh read on confirm gave another plan, and nothing was written.
 */
export type ReleaseDialogData = {
  mode: "move" | "split";
  family: ReleaseFamily;
  targets: TargetRow[];
  changed?: true;
  /** Picked as the dialog opens (043/FR-008); its parts follow as `releaseParts`. */
  target?: string;
};

/**
 * The sprint dialog (040): the projected sprint that starts on `from` and those that follow it, up to the next
 * created one; `count` show, `min` cannot be left out.
 */
export type SprintDialogData = {
  /** The cadence's key. */
  cadence: string;
  from: Day;
  drafts: SprintDraft[];
  count: number;
  min: number;
  context: SprintContext;
  /** Per draft, the start its projected sprint has on the board. */
  starts?: Day[];
  /** Opened by a drop: the move goes on after the creation (FR-016). */
  forMove?: true;
};

/** What the page sends of a sprint draft: the host has the parents and teams. A `SprintDraft` is one. */
export type SprintEntry = { start?: Day; end?: Day; iterations: { name: string }[] };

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
  | { name: "foldedPeople"; value: string[] }
  /** People unfolded in the Members capacity view (051). */
  | { name: "openMembers"; value: string[] };

export type PlannerOptionName = PlannerOption["name"];

export type PlanSnapshot = {
  release?: Release;
  levels: Levels;
  cadences: Cadence[];
  /** Sprints of a team that overlap (046/FR-007); left out when none. */
  overlaps?: SprintOverlap[];
  items: PlanItem[];
  /** Colour, icon and states of the types of `items`. */
  types?: PlanType[];
  /**
   * The types that have the Effort field, for "None" (062/FR-007). Left out until a filter list asks; a type whose
   * fields could not be read is not listed.
   */
  typesWith?: TypesWith;
  /**
   * The added filter fields (062/FR-021), in the order added; their values are in `items[].fields`, by `ref`. Only a
   * "ready" one is filtered by (FR-022). Left out when none.
   */
  addedFields?: AddedField[];
};

/** The options the host keeps (PLANNER-185), as the page shows them; `levels` is left out until chosen. */
export type PlanOptionValues = {
  levels?: { cardId: string; groupId: string | null };
  colourByEpic: boolean;
  hideTitlePrefixes: boolean;
  refreshOnReturn: boolean;
  /** Draw the Related lines (034 FR-001). */
  genericLinks: boolean;
  /** How the arrows of the matches are drawn while finding (042/FR-009): the setting, not a page option. */
  filterArrows: "resting" | "full";
  /** The Capacity planner's grouping (035); the default is By team. */
  grouping?: "team" | "person";
  /** Folded activity groups and people of the Capacity planner (051). */
  foldedActivities?: string[];
  foldedPeople?: string[];
  openMembers?: string[];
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
  /** The release iteration as the sprint of a release-long team (060/FR-001). */
  wholeRelease?: true;
  /** The team's first sprint after the release (045): shown, but not a sprint of the release (060/FR-008). */
  afterRelease?: true;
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
  /** The photo keys (016) of the same people, by person key. */
  photos?: Record<string, string>;
  /** The project's units (048): the labels of the screen. */
  units?: CapacityUnits;
  /** Hours per day of the dashed target line (045/FR-021). */
  dailyTarget: number;
  /** The key that repeats a step on the same day of the other sprints (045/FR-021). */
  repeatModifier: "ctrl" | "alt" | "shift";
};

/** The plan the page draws (037: the page channel's `model`, whole). */
export interface PlannerModel {
  /** The one team palette: the team badges of the axes and lanes read it. */
  teamPalette?: TeamPalette;
  plan: PlanSnapshot;
  /** `romeo-azdo.workingHours`, normalized: the Now line of both planners. */
  workingHours?: WorkingHours;
  footer?: string;
  /** The release in words, for the header: a node's name, or the dates of a range. */
  releaseLabel?: string;
  /** The day work must end by in this release (043/FR-010); the release strip marks it. */
  workEndsBy?: Day;
  options?: PlanOptionValues;
  /** The teams left out of the plan and why (PLANNER-191): drawn as lanes that were not read. */
  unread?: { team: string; reason: string }[];
  /** Epic id (as text) to the colour the user chose. */
  epicColours?: Record<string, string>;
  /** The setting `dateFields` names a field: the page may show the dates-to-sync button. */
  dateFields?: boolean;
  /** Lines "<Type> has no <field>" for the types that lack the field `dateFields` names (033 T012). */
  dateFieldProblems?: string[];
}

/**
 * The user's calendar (061). Dates are YYYY-MM-DD; the link never reaches the page. `me` is the user's person key,
 * the one the capacities use: absent when it is not known, and then nothing shows.
 */
export type CalendarData =
  | { connected: false; me?: string }
  | {
      connected: true;
      me: string;
      days: string[];
      ignored: string[];
      /** Epoch ms of the last read that worked. */
      readAt: number;
      /** The last try did not work. */
      failed: boolean;
    };

/** Host → page. */
export type PlannerHostMessage =
  | PageModelMessage // the plan, whole (`model` is a `PlannerModel`)
  | PageMeasureMessage
  /** What More filters… offers (062): the answer to `filterFields`, and again when the added fields change. */
  | FilterFieldsMessage
  /** Sync dates (033 FR-004): the Features and Epics whose dates differ, sent with each plan; `changed` when the list differs from the one confirmed. */
  | { type: "dateMismatches"; features: number; epics: number; items: SyncRow[]; changed?: true }
  | { type: "loading"; loading: boolean }
  | { type: "pending"; ids: number[] }
  | {
      type: "writeProgress";
      group: string;
      done: number;
      total: number;
      what?: "sprints" | "move" | "split";
    }
  /** Show this item, sent after the plan that draws it (042/FR-014): its chain, or lit alone. */
  | { type: "focus"; id: number; chain: boolean }
  /** The move or split dialog (041); `null` closes it. */
  | { type: "releaseDialog"; dialog: ReleaseDialogData | null }
  /** The possible parts in the picked target (041/FR-008), or why they could not be read. */
  | { type: "releaseParts"; target: string; candidates: PartCandidate[] }
  | { type: "releaseParts"; target: string; error: string }
  /** The answer to `openSprints` (040); `null` closes the dialog. */
  | { type: "sprintDialog"; dialog: SprintDialogData | null }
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
  /** The Capacity planner only (061): sent with `sharedData` and on every change of the connection. */
  | ({ type: "calendar" } & CalendarData)
  /** The Capacity planner asks to see the Changes log (045): the Release planner opens it. */
  | { type: "showChanges" }
  /** A card move written without the dialog (059/FR-013): `group` is what `undo` takes. */
  | { type: "moved"; group: string; id: number; sprint: string }
  /** The Suggestions of the plan (043/FR-001), after each plan and capacity change. */
  | ({ type: "suggestions" } & SuggestionList)
  /**
   * The answer to `selectSuggestion` and, when nothing was written, to `applySuggestion`; `seq` is the one of the
   * selection, so a late answer is ignored. `signature` is what `applySuggestion` sends back; `changed`: these are
   * not the writes the card listed.
   */
  | {
      type: "suggestionPlan";
      key: string;
      option: number;
      seq: number;
      lines: MoveDialogData["lines"];
      /** A change of person: the load of both people, before and after. */
      loads?: SuggestionLoad[];
      signature?: string;
      refusal?: string;
      changed?: true;
      preview?: PlanSnapshot;
    }
  /** A suggestion written whole: `group` is what `undo` takes. */
  | { type: "suggestionApplied"; key: string; group: string; at: number }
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
  /** "Create <label>…" (040/FR-001): the dialog of the cadence's projected sprint that starts then; lock-gated. */
  | { type: "openSprints"; cadence: string; start: Day }
  /** "Create": only names, dates and how many are taken from the page; lock-gated. */
  | { type: "createSprints"; drafts: SprintEntry[] }
  | { type: "cancelSprints" }
  /** The move dialog's target picked (041): the host answers `releaseParts`; lock-gated. */
  | { type: "releaseTarget"; path: string }
  /** "Move" or "Split": the choices and the signature of the plan shown; lock-gated. */
  | { type: "confirmRelease"; choices: ReleaseChoices; signature: string }
  /** Closes the dialog, or stops the write after the current item. */
  | { type: "cancelRelease" }
  /** "Try again" on a family that could not be read whole (041): the host reads the dialog again; lock-gated. */
  | { type: "retryRelease" }
  | { type: "syncDates" }
  | { type: "confirmSync" }
  | { type: "cancelSync" }
  | { type: "undo"; group: string }
  | { type: "setEpicColour"; id: number; colour: string }
  | { type: "openItem"; id: number }
  /** The Suggestions panel is open (or not): the capacity is read only while it is (043/FR-017). */
  | { type: "suggestionsOpen"; visible: boolean }
  /** An option picked (043): the host answers `suggestionPlan`. Not lock-gated. */
  | { type: "selectSuggestion"; key: string; option: number; seq: number }
  /** "Apply": lock-gated; written only when the writes are still those of `signature`. */
  | { type: "applySuggestion"; key: string; option: number; signature: string }
  | { type: "dismissSuggestion"; key: string; verdict: DismissVerdict }
  /** The button of a card without Apply: "Open Split…" or "Move to another release…". */
  | { type: "suggestionSecondary"; key: string }
  /** People or the capacity drawer is shown (or not): the host reads the capacity only while it is (035/FR-023). */
  | { type: "capacityNeeded"; visible: boolean }
  /** A filter needs to know which types have Effort (062/FR-026): the host reads it and sends `typesWith`. */
  | { type: "filterTypesNeeded" }
  /** More filters… (062/FR-020, FR-022): not lock-gated. */
  | FilterFieldsRequest
  /** The Shared capacity screen is open (045): the host sends `sharedData`. */
  | { type: "sharedNeeded" }
  /** A write of the screen (051/FR-010): lock-gated; answered with `sharedWritten`. `base` is what the screen held. */
  | { type: "writeShared"; seq: number; edits: SharedEdits; base: SharedBase }
  /** 061: `calendarConnect` runs the Connect command, `calendarRetry` reads again. Not lock-gated. */
  | { type: "calendarConnect" }
  | { type: "calendarRetry" }
  /** 061/FR-009: days (YYYY-MM-DD) to hide from the differences, or to show again. */
  | { type: "calendarIgnore"; days: string[] }
  | { type: "calendarRestore"; days: string[] }
  /** The capacity dialog saves the settings of the project (035/FR-005); the host answers `capacitySettingsResult`. */
  | { type: "capacitySettings"; value: ProjectCapacity }
  /** An activity rule of this source is being edited: the host reads its known values (035/FR-020); `field` for a Field rule. */
  | { type: "ruleValues"; source: ActivityRuleSource; field?: string }
  /** The activity rules being edited (not saved): the host counts the items they give no activity (035/FR-011). */
  | { type: "activityUnmatched"; seq: number; rules: ActivityRule[] }
  /** The Release planner's button: the host opens the Capacity planner beside it (035). */
  | { type: "openCapacityPlanner" }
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
const MAX_FIELD_REF = 256;
/** The days of one ignore or restore (061): a few years of them. */
export const MAX_CALENDAR_DAYS = 1000;
const MAX_DAY = 1_000_000;

const isKey = (v: unknown): v is string => typeof v === "string" && v !== "" && v.length <= MAX_ID;
/** A list of at most 500 keys (051 fold storage). */
const isKeyList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length <= 500 && v.every(isKey);
/** A suggestion's key: its kind and the ids or names it is about. */
const MAX_SUGGESTION_KEY = 512;
const isSuggestionKey = (v: unknown): v is string =>
  typeof v === "string" && v !== "" && v.length <= MAX_SUGGESTION_KEY;
const isOptionIndex = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v < MAX_LIST;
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
    case "openMembers":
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

/** A cadence's key lists its sprints' dates; a name is checked (255 at most) by the host's own rules. */
const MAX_CADENCE = 5000;
const MAX_NAME = 1000;

function parseSprintEntries(raw: unknown): SprintEntry[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_LIST) return undefined;
  const out: SprintEntry[] = [];
  for (const item of raw as unknown[]) {
    if (typeof item !== "object" || item === null) return undefined;
    const { start, end, iterations } = item as Record<string, unknown>;
    if (start !== undefined && !isDay(start)) return undefined;
    if (end !== undefined && !isDay(end)) return undefined;
    if (!Array.isArray(iterations) || iterations.length > MAX_LIST) return undefined;
    const names: { name: string }[] = [];
    for (const iteration of iterations as unknown[]) {
      const name = (iteration as { name?: unknown } | null)?.name;
      if (typeof name !== "string" || name.length > MAX_NAME) return undefined;
      names.push({ name });
    }
    out.push({
      ...(start === undefined ? {} : { start }),
      ...(end === undefined ? {} : { end }),
      iterations: names,
    });
  }
  return out;
}

/** An iteration path. */
const MAX_PATH = 4000;
/** The parts and ticked items of a family (up to about 500 items). */
const MAX_FAMILY = 5000;
/** The signature spells the whole plan out. */
const MAX_SIGNATURE = 2_000_000;

const isPath = (v: unknown): v is string =>
  typeof v === "string" && v !== "" && v.length <= MAX_PATH;

function parsePart(raw: unknown): PartChoice | undefined {
  if (raw === "itself") return raw;
  if (typeof raw !== "object" || raw === null) return undefined;
  const { join, copy } = raw as Record<string, unknown>;
  if (isId(join)) return { join };
  return typeof copy === "string" && copy.length <= MAX_NAME ? { copy } : undefined;
}

function parseReleaseChoices(raw: unknown): ReleaseChoices | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const { target, parts, ticked } = raw as Record<string, unknown>;
  if (!isPath(target) || typeof parts !== "object" || parts === null) return undefined;
  const entries = Object.entries(parts);
  if (entries.length > MAX_FAMILY) return undefined;
  const out: ReleaseChoices["parts"] = {};
  for (const [key, value] of entries) {
    const part = parsePart(value);
    if (!isId(Number(key)) || !part) return undefined;
    out[Number(key)] = part;
  }
  if (ticked === undefined) return { target, parts: out };
  return Array.isArray(ticked) && ticked.length <= MAX_FAMILY && ticked.every(isId)
    ? { target, parts: out, ticked: ticked as number[] }
    : undefined;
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
    case "cancelSprints":
    case "cancelRelease":
    case "retryRelease":
    case "calendarConnect":
    case "calendarRetry":
      return { type: o["type"] };
    case "calendarIgnore":
    case "calendarRestore": {
      const days = o["days"];
      return Array.isArray(days) &&
        days.length > 0 &&
        days.length <= MAX_CALENDAR_DAYS &&
        days.every(isCalendarDay)
        ? { type: o["type"], days: days as string[] }
        : undefined;
    }
    case "releaseTarget":
      return isPath(o["path"]) ? { type: "releaseTarget", path: o["path"] } : undefined;
    case "confirmRelease": {
      const choices = parseReleaseChoices(o["choices"]);
      const signature = o["signature"];
      return choices && typeof signature === "string" && signature.length <= MAX_SIGNATURE
        ? { type: "confirmRelease", choices, signature }
        : undefined;
    }
    case "openSprints": {
      const { cadence, start } = o;
      return typeof cadence === "string" &&
        cadence !== "" &&
        cadence.length <= MAX_CADENCE &&
        isDay(start)
        ? { type: "openSprints", cadence, start }
        : undefined;
    }
    case "createSprints": {
      const drafts = parseSprintEntries(o["drafts"]);
      return drafts ? { type: "createSprints", drafts } : undefined;
    }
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
    case "suggestionsOpen":
      return typeof o["visible"] === "boolean"
        ? { type: "suggestionsOpen", visible: o["visible"] }
        : undefined;
    case "selectSuggestion":
      return isSuggestionKey(o["key"]) && isOptionIndex(o["option"]) && isSeq(o["seq"])
        ? { type: "selectSuggestion", key: o["key"], option: o["option"], seq: o["seq"] }
        : undefined;
    case "applySuggestion": {
      const signature = o["signature"];
      return isSuggestionKey(o["key"]) &&
        isOptionIndex(o["option"]) &&
        typeof signature === "string" &&
        signature.length <= MAX_SIGNATURE
        ? { type: "applySuggestion", key: o["key"], option: o["option"], signature }
        : undefined;
    }
    case "dismissSuggestion": {
      const verdict = o["verdict"];
      return isSuggestionKey(o["key"]) && (verdict === "notNow" || verdict === "wrong")
        ? { type: "dismissSuggestion", key: o["key"], verdict }
        : undefined;
    }
    case "suggestionSecondary":
      return isSuggestionKey(o["key"]) ? { type: "suggestionSecondary", key: o["key"] } : undefined;
    case "capacityNeeded":
      return typeof o["visible"] === "boolean"
        ? { type: "capacityNeeded", visible: o["visible"] }
        : undefined;
    case "filterTypesNeeded":
      return { type: "filterTypesNeeded" };
    case "filterFields":
      return { type: "filterFields" };
    case "addFilterField":
    case "removeFilterField": {
      const ref = o["ref"];
      return typeof ref === "string" && ref !== "" && ref.length <= MAX_FIELD_REF
        ? { type: o["type"], ref }
        : undefined;
    }
    case "openCapacityPlanner":
      return { type: "openCapacityPlanner" };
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
    case "writeShared": {
      const edits = readSharedEdits(o["edits"]);
      const base = readSharedBase(o["base"]);
      return isSeq(o["seq"]) && typeof edits !== "string" && typeof base !== "string"
        ? { type: "writeShared", seq: o["seq"], edits, base }
        : undefined;
    }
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

/** A day off bound: a plain day or the timestamp Azure DevOps reads (`2026-12-15T00:00:00Z`). */
const isDayOffDate = (v: unknown): v is string =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.test(v) &&
  !Number.isNaN(Date.parse(v));
const isCalendarDay = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isSeq = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

/**
 * Why the page's `writeShared` was refused, or undefined when it is not one or it is fine. The
 * panel answers with it, so the page does not wait for an answer that never comes.
 */
export function applySharedProblem(raw: unknown): string | undefined {
  if (!isRecord(raw) || raw["type"] !== "writeShared") return undefined;
  const edits = readSharedEdits(raw["edits"]);
  if (typeof edits === "string") return edits;
  if (!isSeq(raw["seq"])) return "the write has no number";
  const base = readSharedBase(raw["base"]);
  if (typeof base === "string") return base;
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
        if (!isRecord(r) || !isDayOffDate(r["start"]) || !isDayOffDate(r["end"]))
          return `${person}: a days off range of the base has no dates`;
        daysOff.push({ start: r["start"], end: r["end"] });
      }
      sprintsOut[k] = { activities, daysOff };
    }
    out[person] = sprintsOut;
  }
  return out;
}

/** The edits of `writeShared`, checked; a string says what is wrong (the page is not trusted). */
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
  const ranges = (field: unknown): SharedEdits["daysOff"] | string => {
    const byPerson: SharedEdits["daysOff"] = {};
    if (!isRecord(field)) return "the days off are not a map of people";
    for (const [person, list] of Object.entries(field)) {
      if (!Array.isArray(list)) return `${person}: the days off are not a list`;
      if (list.length > MAX_LIST)
        return `${person}: ${list.length} days off ranges (at most ${MAX_LIST})`;
      const out: { start: string; end: string }[] = [];
      for (const r of list) {
        if (!isRecord(r) || !isDayOffDate(r["start"]) || !isDayOffDate(r["end"]))
          return `${person}: a days off range has no dates`;
        out.push({ start: r["start"], end: r["end"] });
      }
      byPerson[person] = out;
    }
    return byPerson;
  };
  const daysOff = ranges(v["daysOff"]);
  if (typeof daysOff === "string") return daysOff;
  const copyDaysOff = v["copyDaysOff"] === undefined ? undefined : ranges(v["copyDaysOff"]);
  if (typeof copyDaysOff === "string") return copyDaysOff;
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
  return { hours, daysOff, ...(copyDaysOff ? { copyDaysOff } : {}), join, leave };
}
