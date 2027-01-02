import { parseRelations } from "../core/links/parseRelations";
import { readWorkItems, type BatchItem, type BatchShape } from "../azdo/batch";
import type { UpdateStateResult } from "../azdo/endpoints/wit";
import { withFeature } from "../azdo/feature";
import type { Gateway } from "../azdo/gateway";
import { landItem, readerFor, toUpdateResult, writerFor } from "./data/readers";
import { workItemKey } from "./data/collections";
import type { Reader } from "./data/reader";
import type { Writer } from "./data/writes";
import { dayToIso } from "../core/planner/dates";
import {
  failGroup,
  groupsFor,
  newGroup,
  pruneLog,
  recordGroup,
  releaseKey,
  withLine,
  type ChangeLog,
} from "../core/planner/changes";
import { classify, isRemoved } from "../core/process/stateCategory";
import { dropTarget } from "../core/planner/drop";
import {
  shiftBy,
  shiftFeature,
  type ShiftItem,
  type ShiftTask,
} from "../core/planner/featureShift";
import {
  HIERARCHY_REVERSE,
  ITERATION_FIELD,
  placeOfSprint,
  planFeatureShift,
  planMove,
  planParentDrop,
  planParentDropSeveral,
  planSeveral,
  type ShiftPlan,
  type ParentDropRead,
  type MoveItem,
  type MoveTask,
} from "../core/planner/move";
import { planIterationFix, planTeamValueFix, type ParentFixItem } from "../core/planner/parentFix";
import { advance, pendingIds, writingOf, type PendingMove } from "../core/planner/pending";
import { inReleaseShown } from "../core/planner/releaseTargets";
import type { SuggestionEdit } from "../core/planner/suggestions/types";
import { includesName } from "../core/process/names";
import type { Release, TeamSprint } from "../core/planner/release";
import { planSync, sameList, type SyncItem } from "../core/planner/sync";
import {
  parentDrop,
  type ParentDrop,
  type ParentDropItem,
  type ParentDropTask,
} from "../core/planner/parentDrop";
import { checkGroupDrop, type GroupDrop, type GroupItem } from "../core/planner/multiMove";
import { notCreated, type SprintNeeds } from "../core/planner/needs";
import {
  checkLinkEnds,
  checkNewLink,
  describeEdit,
  describeLink,
  editEnds,
  endsOf,
  linkEditOps,
  type LinkEdit,
} from "../core/planner/linkEdits";
import { displayOf, identityOf, planEstimate } from "../core/planner/assignPlan";
import { ASSIGNEE_FIELD, planAssign, type AssignRead } from "../core/planner/people/assign";
import type { Meter } from "../core/planner/people/load";
import { samePath } from "../core/sprints/paths";
import {
  afterUndo,
  assignUndoOps,
  conflictLine,
  copyUndoOps,
  linkUndoOps,
  planCopyUndo,
  planUndo,
  relationOps,
  removedStateOf,
  type CopyUndo,
  type UndoOutcome,
} from "../core/planner/undo";
import { linesOf, pathName, type WritePlan } from "../core/planner/writes";
import type { DateRange } from "../core/sprints/workingDays";
import type { ProcessModel } from "../core/process/model";
import type {
  ChangeGroup,
  Day,
  MoveDialogData,
  PlannerHostMessage,
} from "../webview/plannerProtocol";
import type { Connection } from "./connectionStore";
import type { LoadedPlan } from "./plannerStore";
import { MOVE_LOCKED, type SprintSlot, type WaitingMove } from "./sprintCreator";
import {
  readMoveDates,
  readParentDropManyDates,
  readSeveralDates,
  planSyncItems,
  readSyncItems,
  type PlannerDatesDeps,
} from "./plannerDates";
import type { Storage } from "./timelineStore";

// The writes of the Release planner (032, FR-012 to FR-016): one action at a time (a second one while one runs
// is refused), each PATCH with `test /rev`, every answered write recorded in the change log of the release
// (`globalState`) before the next starts, and the plan read again at the end. The host re-checks every drop:
// the page is only asked to draw (constitution III). No `vscode` import.

const FEATURE = "releasePlanner";
export const CHANGES_KEY = "romeo-azdo.planner.changes";
const HIERARCHY_FORWARD = "System.LinkTypes.Hierarchy-Forward";
const CHILD_FIELDS = [
  "System.Title",
  "System.WorkItemType",
  "System.State",
  "System.IterationPath",
];

export interface PlannerWriterDeps {
  gateway: Gateway;
  /** The ready connection; undefined: signed out. */
  connection: () => Connection | undefined;
  /** The plan on screen. */
  plan: () => LoadedPlan | undefined;
  process: () => Promise<ProcessModel>;
  /** The lane team's working days and the days off of the sprint (team settings, cached); none: the defaults. */
  teamDays?: (
    team: string,
    sprintPath: string,
  ) => Promise<{ workingDays: string[]; daysOff: DateRange[] } | undefined>;
  /** `globalState`: the change log of every release. */
  storage: Storage;
  /**
   * The capacity settings of the project (035): the mode, and the estimate field (the setting, else the Effort
   * role's). Assign is refused when a mode is set but is not PBI estimates (FR-015); absent: not checked.
   */
  capacity?: () => { mode?: "taskHours" | "pbiEstimates"; estimateField?: string } | undefined;
  /**
   * The meter of a person in a sprint of a team (035/FR-015): the dialog's capacity line. `sprint` is the iteration
   * path; none: no capacity data there.
   */
  meters?: (person: string, team: string, sprintPath: string) => Meter | undefined;
  /**
   * A person by key (identity id) or sign-in name (035/FR-015): the sign-in name to write and the name to show.
   * Absent or unknown: the value given is written and shown as it is.
   */
  personOf?: (key: string) => { signIn?: string; name?: string } | undefined;
  /** The estimate a PBI adds to a load (035): none when it has none. */
  estimateOf?: (id: number) => number | undefined;
  /** The reads of the date lines (033/FR-003); absent: a move writes no dates. */
  dates?: PlannerDatesDeps;
  /** Reads the plan again after a write (the disk cache keeps what did not change). */
  reload: () => Promise<void>;
  /** A link edit that went through (034): the model is patched in place and the plan sent again, no reload. Absent: reload. */
  applyLinkEdit?: (edit: LinkEdit) => void;
  post: (message: PlannerHostMessage) => void;
  /** The writer of an organization (036/FR-013): every PATCH goes through it; absent: one over the gateway. */
  writer?: (org: string) => Writer;
  now?: () => number;
  newId?: () => string;
  /**
   * Sprint creation (040): its groups are undone there, and a drop into
   * projected sprints asks it to create them first (FR-015). Absent: such a drop is refused.
   */
  sprints?: {
    openForMove(move: WaitingMove): Promise<void>;
    owns(groupId: string): boolean;
    undo(groupId: string): Promise<void>;
  };
}

type ParentFixEdit = Extract<SuggestionEdit, { type: "teamValue" | "toParentIteration" }>;

/** The Feature a drop lands on, as read just before. */
interface ParentFeature {
  type: string;
  title: string;
  url: string;
  teamValue?: string;
}

const itemUrlOf = (org: string, id: number): string =>
  `https://dev.azure.com/${encodeURIComponent(org)}/_apis/wit/workItems/${String(id)}`;
const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const idOf = (url: string): number | undefined => {
  const n = Number(/(\d+)\/?$/.exec(url)?.[1]);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
};

const OTHER_PLAN = "The move was not made: another release or project is on screen.";
const NOT_IN_PLAN = "The move was not made: the new sprints are not on the plan.";
const NEEDS_MORE = "The move was not made: it now needs other sprints that are not created yet.";
const WAIT = "Wait for the current move to finish.";

/** Why nothing can be planned or written. */
export interface Refusal {
  refusal: string;
}

/** A write planned on a fresh read, not asked and not written yet. */
export interface PlannedWrite<P extends WritePlan = WritePlan> {
  plan: P;
  /** The release in whose change log it goes. */
  key: string;
  moves: PendingMove[];
}

/** What `writePlan` did; "failed": a step was refused (already shown), what was written is in the log. */
export type WriteOutcome =
  | { status: "written"; group: string }
  | { status: "failed" }
  | { status: "changed" }
  | { status: "refused"; refusal: string };

/** What a person approved: the item, operations and expected revision (`test /rev`) of each step. */
export const writeSignature = (plan: WritePlan): string =>
  JSON.stringify(plan.steps.map((s) => [s.request.id, s.request.ops]));

const movesOf = (plan: WritePlan): PendingMove[] =>
  plan.steps
    .filter((s) => s.line.field === ITERATION_FIELD)
    .map((s) => ({ id: s.line.id, path: s.line.new }));

/** A drop whose checks passed. */
interface CheckedDrop {
  connection: Connection;
  release: Release;
  /** The sprints the drop was checked on. */
  sprints: readonly TeamSprint[];
  sprintName: string;
  needs: SprintNeeds | undefined;
  /** Reads the item fresh and plans the move. */
  read: () => Promise<Refusal | PlannedWrite<ReturnType<typeof planMove>>>;
}

/** A move planned again after its sprints were created (040/FR-016). */
interface Replay {
  /** The sprints of the drop, the needed ones replaced by those created: the dates are still the old ones. */
  sprints: TeamSprint[];
  /** The plan locked since "Create". */
  dropped: () => boolean;
}

/** Why picked cards do not move; a sprint still to create refuses when it cannot be asked for. */
function groupRefusal(group: GroupDrop, canCreate: boolean): string | undefined {
  const uncreated =
    !canCreate && group.needs ? group.moves.find((m) => m.sprint.projected) : undefined;
  return uncreated
    ? `#${String(uncreated.item.id)}: ${notCreated(uncreated.sprint.name)}`
    : group.refusal;
}

/** The plan's sprint of the same iteration: what is written and shown takes its dates. */
function asPlanned(current: readonly TeamSprint[], sprint: TeamSprint): TeamSprint {
  const found = current.find(
    (s) => !s.projected && s.team === sprint.team && samePath(s.path, sprint.path),
  );
  return found ?? sprint;
}

/** The key of a release in the change log. */
export function releaseKeyOf(release: Release): string {
  return release.kind === "node"
    ? releaseKey({ path: release.path })
    : releaseKey({ start: dayToIso(release.start), end: dayToIso(release.end) });
}

/** Every sprint of the plan, real and projected, for the drop check: projected ones per team of their cadence. */
export function planSprints(plan: LoadedPlan): TeamSprint[] {
  return plan.cadences.flatMap((c) =>
    c.sprints.flatMap((s) =>
      s.projected
        ? c.teams.map((team) => ({
            team,
            path: "",
            name: s.label,
            start: s.start,
            end: s.end,
            projected: true as const,
            cadence: { key: c.key, start: s.start },
          }))
        : s.members,
    ),
  );
}

/** A dialog plan as a planned write, or its refusal. */
function asPlannedWrite(plan: ShiftPlan, key: string): Refusal | PlannedWrite<ShiftPlan> {
  if (plan.refusal || !plan.dialog) return { refusal: plan.refusal ?? "Nothing to write." };
  return { plan, key, moves: movesOf(plan) };
}

interface Awaiting {
  plan: WritePlan;
  key: string;
  moves: PendingMove[];
  /** Sync (033/FR-004): Cancel stops the steps after the current one. */
  cancellable?: true;
}

type DateMismatches = Extract<PlannerHostMessage, { type: "dateMismatches" }>;

export class PlannerWriter {
  private isRunning = false;
  /** `cancel` came while the running action was still reading: its dialog is not asked. */
  private cancelled = false;
  private awaiting: Awaiting | undefined;
  private readonly now: () => number;
  private seq = 0;
  /** The list of the last `dateMismatches` sent: what the person confirms (033/FR-004). */
  private syncList: SyncItem[] = [];
  private stopSync = false;

  constructor(private readonly deps: PlannerWriterDeps) {
    this.now = deps.now ?? Date.now;
  }

  private get running(): boolean {
    return this.isRunning;
  }

  private set running(value: boolean) {
    this.isRunning = value;
    if (value) this.cancelled = false;
  }

  /** A read of the planner: what comes lands in the shared layer, so the writer tests the rev it read. */
  async read(org: string, ids: readonly number[], shape: BatchShape): Promise<BatchItem[]> {
    const items = await readWorkItems(this.deps.gateway, org, ids, shape);
    const reader = readerFor(org, this.deps.gateway);
    for (const item of items) landItem(reader, item, this.now());
    return items;
  }

  /** One PATCH through the writer: it adds `test /rev`, rolls back and notifies a refusal. */
  async patch(
    org: string,
    id: number,
    ops: readonly { op: string; path: string; value?: unknown }[],
  ): Promise<UpdateStateResult> {
    const reader: Reader = readerFor(org, this.deps.gateway);
    // The plan's items are held (read through the reader); an item that is not is read first.
    await reader.want([id], [], { feature: FEATURE }).catch(() => undefined);
    const writer = this.deps.writer?.(org) ?? writerFor(org, this.deps.gateway, () => {});
    // The writer adds `test /rev` itself, at the rev of the row (just read or answered).
    const [first, ...rest] = ops;
    const own = first?.op === "test" && first.path === "/rev";
    return toUpdateResult(await writer.write({ id, ops: own ? rest : ops }));
  }

  private heldRev(org: string, id: number): number {
    const rows = readerFor(org, this.deps.gateway).collections.workItems;
    return rows.get(workItemKey(org, id))?.rev ?? 0;
  }

  /** A write is running or a move waits for its confirmation. */
  get busy(): boolean {
    return this.running || this.awaiting !== undefined;
  }

  /** The change log of the release on screen, newest first. */
  changes(): ChangeGroup[] {
    const release = this.deps.plan()?.release;
    return release ? groupsFor(this.log(), releaseKeyOf(release), this.now()) : [];
  }

  private log(): ChangeLog {
    return this.deps.storage.get<ChangeLog>(CHANGES_KEY) ?? {};
  }

  /** Takes the busy flag for writes made elsewhere (040); the answer gives it back. Undefined: already busy. */
  hold(): (() => void) | undefined {
    if (this.busy) return undefined;
    this.running = true;
    return () => {
      this.running = false;
    };
  }

  /**
   * A group written by something else (Shared capacity, 045; sprints, 040): recorded in the log of the release
   * `key`, else of the one on screen.
   */
  async record(group: ChangeGroup, key?: string): Promise<void> {
    const release = this.deps.plan()?.release;
    const at = key ?? (release ? releaseKeyOf(release) : undefined);
    if (at !== undefined) await this.save(at, group);
  }

  /** A group of the release on screen, by id. */
  groupById(id: string): ChangeGroup | undefined {
    return this.changes().find((g) => g.id === id);
  }

  private async save(key: string, group: ChangeGroup): Promise<void> {
    await this.deps.storage.update(
      CHANGES_KEY,
      pruneLog(recordGroup(this.log(), key, group, this.now()), this.now()),
    );
    this.deps.post({ type: "changes", groups: this.changes() });
  }

  private refuse(message: string): void {
    this.deps.post({ type: "error", message });
  }

  /**
   * The move that waits for its sprints: planned again by `again` on the reloaded plan, only for the same
   * connection and release, with each needed projected sprint of `sprints` replaced by the one created.
   */
  private waitFor(
    drop: { connection: Connection; release: Release; sprints: readonly TeamSprint[] },
    needs: SprintNeeds,
    lands: readonly SprintSlot[],
    again: (replay: Replay) => Promise<void>,
  ): WaitingMove {
    const { org, project } = drop.connection;
    const key = releaseKeyOf(drop.release);
    return {
      needs,
      lands,
      go: async (made, dropped) => {
        const c = this.deps.connection();
        const loaded = this.deps.plan();
        const release = loaded?.release;
        if (!c || c.org !== org || c.project !== project || !release)
          return this.refuse(OTHER_PLAN);
        if (releaseKeyOf(release) !== key) return this.refuse(OTHER_PLAN);
        const current = planSprints(loaded);
        const landed = lands.map((slot) =>
          made.find((m) => m.team === slot.team && m.start === slot.start),
        );
        const onPlan = (m: (typeof landed)[number]): boolean =>
          current.some((s) => !s.projected && s.team === m?.team && samePath(s.path, m.path));
        if (!landed.every(onPlan)) return this.refuse(NOT_IN_PLAN);
        const sprints = drop.sprints.map((old): TeamSprint => {
          const created = landed.find(
            (m) => old.projected && m?.team === old.team && m.start === old.cadence?.start,
          );
          if (!created) return old;
          const { team, start, end } = old;
          return { team, path: created.path, name: created.name, start, end };
        });
        await again({ sprints, dropped });
      },
    };
  }

  /** A replay whose plan locked while it read: said, and nothing more is done. */
  private lockedOut(replay: Replay | undefined): boolean {
    if (!replay?.dropped()) return false;
    this.refuse(MOVE_LOCKED);
    return true;
  }

  /** A drop of the page: checked again here on the plan on screen, then written or put to the dialog. */
  async drop(id: number, lane: string, day: Day, replay?: Replay): Promise<void> {
    if (this.busy) return this.refuse(WAIT);
    const canCreate = this.deps.sprints !== undefined;
    const found = this.checkDrop(id, lane, day, canCreate, replay);
    // Not awaited when there is nothing to wait for: the busy flag is taken at once.
    const checked = found instanceof Promise ? await found : found;
    if ("refusal" in checked) return this.refuse(checked.refusal);
    const { connection, release, sprints, sprintName, needs } = checked;
    let toCreate: WaitingMove | undefined;
    let moved: { group: string; id: number; sprint: string } | undefined;
    this.running = true;
    try {
      const planned = await checked.read();
      if ("refusal" in planned) return this.refuse(planned.refusal);
      const { plan, key, moves } = planned;
      if (this.lockedOut(replay)) return;
      if (needs) {
        if (this.cancelled) return;
        const slot = { team: lane, start: needs.starts[0] as Day };
        const asked = { connection, release, sprints };
        // The dialog opens below, once the busy flag is back.
        toCreate = this.waitFor(asked, needs, [slot], (next) => this.drop(id, lane, day, next));
      } else if (plan.needsDialog && plan.dialog) {
        if (this.cancelled) return;
        this.awaiting = { plan, key, moves };
        const dialog: MoveDialogData = {
          itemId: plan.dialog.itemId,
          title: plan.dialog.title,
          lines: plan.dialog.lines,
        };
        this.deps.post({ type: "moveDialog", dialog });
        return;
      } else {
        const group = await this.execute(planned);
        if (group !== undefined) moved = { group, id, sprint: sprintName };
      }
    } catch (e) {
      this.refuse(messageOf(e));
    } finally {
      this.running = false;
    }
    // Only now: an Undo clicked before the reload ends would be refused as busy (059/FR-013).
    if (moved) this.deps.post({ type: "moved", ...moved });
    if (toCreate) await this.deps.sprints?.openForMove(toCreate);
  }

  /** The move of `drop`, read fresh and planned: nothing asked or written. A sprint still to create refuses. */
  async planDrop(
    id: number,
    lane: string,
    day: Day,
  ): Promise<Refusal | PlannedWrite<ReturnType<typeof planMove>>> {
    try {
      const checked = await this.checkDrop(id, lane, day, false);
      return "refusal" in checked ? checked : await checked.read();
    } catch (e) {
      return { refusal: messageOf(e) };
    }
  }

  /** The checks of a drop on the plan on screen; a promise only when the team's days are to be read. */
  private checkDrop(
    id: number,
    lane: string,
    day: Day,
    canCreate: boolean,
    replay?: Replay,
  ): Refusal | CheckedDrop | Promise<Refusal | CheckedDrop> {
    const c = this.deps.connection();
    const loaded = this.deps.plan();
    const release = loaded?.release;
    const item = loaded?.snapshot.items.find((i) => i.id === id);
    if (!c || !loaded || !release || !item) return { refusal: "That item is not on the board." };
    if (item.level !== "requirement" && item.level !== "bug")
      return { refusal: "Only requirements and bugs can be moved." };
    const outside = loaded.model.items.find((i) => i.id === id)?.outside;
    const current = planSprints(loaded);
    const input = {
      lane,
      sprints: replay?.sprints ?? current,
      day,
      item,
      ...(outside ? { outside } : {}),
    };
    const onTarget = (target: ReturnType<typeof dropTarget>): Refusal | CheckedDrop => {
      const found = target.sprint;
      if (target.refused || !found) return { refusal: target.refused ?? "Not a sprint." };
      const { needs } = target;
      if (needs && (replay || !canCreate))
        return { refusal: replay ? NEEDS_MORE : notCreated(found.name) };
      const sprint = asPlanned(current, found);
      const read = async (): Promise<Refusal | PlannedWrite<ReturnType<typeof planMove>>> => {
        const process = await this.deps.process();
        const fresh = await this.readMove(c, loaded, id);
        if (!fresh) return { refusal: `#${String(id)} could not be read.` };
        const dates =
          this.deps.dates && !needs
            ? await readMoveDates(this.deps.dates, c, loaded, process, current, id)
            : undefined;
        const plan = planMove(
          {
            process,
            item: fresh.item,
            tasks: fresh.tasks,
            target: {
              path: sprint.path,
              name: sprint.name,
              days: placeOfSprint(sprint),
            },
            ...(dates ? { dates } : {}),
            ...(loaded.levels.task?.name ? { childName: loaded.levels.task.name } : {}),
            // A plan with its lines even when `drop` needs no dialog: a caller of `planDrop` lists them.
          },
          true,
        );
        if (plan.refusal || plan.steps.length === 0)
          return { refusal: plan.refusal ?? "Nothing to write." };
        return { plan, key: releaseKeyOf(release), moves: movesOf(plan) };
      };
      return {
        connection: c,
        release,
        sprints: input.sprints,
        sprintName: sprint.name,
        needs,
        read,
      };
    };
    const target = dropTarget(input);
    const { teamDays } = this.deps;
    if (!target.sprint || target.sprint.projected || !teamDays) return onTarget(target);
    return teamDays(lane, target.sprint.path)
      .catch(() => undefined)
      .then((days) => onTarget(days ? dropTarget({ ...input, ...days }) : target));
  }

  /**
   * A Feature card dragged N sprints (033/FR-005): N is worked out here from the days, the Feature's lane items and
   * their Tasks are read fresh (batches of 200), and the shift is planned again; what the page allowed wrongly is refused.
   */
  async dropFeature(
    featureId: number,
    lane: string,
    grabDay: Day,
    day: Day,
    replay?: Replay,
  ): Promise<void> {
    if (this.busy) return this.refuse(WAIT);
    const c = this.deps.connection();
    const loaded = this.deps.plan();
    const release = loaded?.release;
    const feature = loaded?.snapshot.items.find((i) => i.id === featureId);
    if (!c || !loaded || !release || !feature) return this.refuse("That item is not on the board.");
    if (feature.level !== "card")
      return this.refuse("Only a card-level item can be moved this way.");
    const current = planSprints(loaded);
    const sprints = replay?.sprints ?? current;
    const by = shiftBy(sprints, lane, grabDay, day);
    if (by === undefined) return this.refuse("Drop the card on a sprint of this lane.");
    let toCreate: WaitingMove | undefined;
    this.running = true;
    try {
      const process = await this.deps.process();
      const fresh = await this.readShift(c, loaded, process, featureId, lane);
      if (typeof fresh === "string") return this.refuse(fresh);
      const shift = shiftFeature({
        process,
        featureId,
        lane,
        by,
        sprints,
        items: fresh.items,
        tasks: fresh.tasks,
      });
      if (shift.refused) return this.refuse(shift.refused);
      const { needs } = shift;
      const uncreated = needs && shift.moves.find((m) => m.to.projected);
      if (uncreated && (replay || !this.deps.sprints))
        return this.refuse(
          replay
            ? NEEDS_MORE
            : `#${String(uncreated.id)} would land in ${uncreated.to.name}, which is not created yet.`,
        );
      const first = shift.moves.find((m) => !m.task);
      const dates =
        this.deps.dates && first && !needs
          ? await readMoveDates(this.deps.dates, c, loaded, process, current, first.id)
          : undefined;
      const plan = planFeatureShift({
        shift: {
          ...shift,
          moves: shift.moves.map((m) => ({ ...m, to: asPlanned(current, m.to) })),
        },
        read: fresh.read,
        featureTitle: feature.title,
        ...(dates ? { dates } : {}),
      });
      if (plan.refusal || !plan.dialog) return this.refuse(plan.refusal ?? "Nothing to write.");
      if (this.lockedOut(replay)) return;
      if (needs) {
        if (this.cancelled) return;
        const lands = shift.moves.flatMap((m) =>
          m.to.projected && m.to.cadence ? [{ team: lane, start: m.to.cadence.start }] : [],
        );
        toCreate = this.waitFor({ connection: c, release, sprints }, needs, lands, (next) =>
          this.dropFeature(featureId, lane, grabDay, day, next),
        );
      } else await this.ask(plan, releaseKeyOf(release));
    } catch (e) {
      this.refuse(messageOf(e));
    } finally {
      this.running = false;
    }
    if (toCreate) await this.deps.sprints?.openForMove(toCreate);
  }

  /**
   * Requirements and bugs dropped on a Feature card (033/FR-007, FR-008, FR-010): each item, its Tasks and the Feature
   * are read fresh (batches of 200), each drop is planned again, and one refusal refuses all (nothing is written);
   * then the dialog asks, with the lines grouped per item. The date parents are read once for all.
   */
  async dropOnFeature(ids: readonly number[], featureId: number, lane: string): Promise<void> {
    if (this.busy) return this.refuse(WAIT);
    await this.askPlanned(this.checkOnFeature(ids, featureId, lane));
  }

  /**
   * The re-parent of `dropOnFeature`, read fresh and planned: nothing asked or written. `lane`: one for all, or each
   * item's own (043/FR-007), so that the dates of a Feature are written once.
   */
  async planOnFeature(
    ids: readonly number[],
    featureId: number,
    lane: string | ((id: number) => string | undefined),
  ): Promise<Refusal | PlannedWrite<ShiftPlan>> {
    return this.planned(this.checkOnFeature(ids, featureId, lane));
  }

  private checkOnFeature(
    ids: readonly number[],
    featureId: number,
    lane: string | ((id: number) => string | undefined),
  ): Refusal | (() => Promise<Refusal | PlannedWrite<ShiftPlan>>) {
    const c = this.deps.connection();
    const loaded = this.deps.plan();
    const release = loaded?.release;
    if (!c || !loaded || !release || ids.length === 0)
      return { refusal: "That item is not on the board." };
    const feature = loaded.model.items.find((i) => i.id === featureId);
    if (!feature || ids.some((id) => !loaded.model.items.some((i) => i.id === id)))
      return { refusal: "That item is not on the board." };
    if (feature.level !== "card") return { refusal: "Only a card-level item can be a parent." };
    const laneOf = typeof lane === "string" ? () => lane : lane;
    for (const id of ids) {
      const name = laneOf(id);
      if (!loaded.owners.some((t) => t.name === name))
        return { refusal: `${name ?? `#${String(id)}`} is not a planner team.` };
    }
    return async () => {
      const process = await this.deps.process();
      const sprints = planSprints(loaded);
      const entries: { drop: ParentDrop; read: ParentDropRead }[] = [];
      const staying: { id: number; why: string }[] = [];
      let featureRead: ParentFeature | undefined;
      for (const id of new Set(ids)) {
        const modelItem = loaded.model.items.find((i) => i.id === id);
        if (!modelItem) return { refusal: "That item is not on the board." };
        const lane = laneOf(id) as string;
        const owner = loaded.owners.find((t) => t.name === lane) as (typeof loaded.owners)[number];
        const fresh = await this.readParentDrop(c, loaded, id, featureId, owner.field, featureRead);
        if (typeof fresh === "string") return { refusal: fresh };
        featureRead = fresh.feature;
        if (ids.length > 1 && fresh.parentId === featureId && modelItem.team === lane) {
          staying.push({ id, why: `already under #${String(featureId)}` });
          continue;
        }
        const item: ParentDropItem = {
          id,
          type: fresh.item.type,
          state: fresh.item.state,
          iterationPath: fresh.item.iterationPath,
          ...(modelItem.team === undefined ? {} : { team: modelItem.team }),
          ...(fresh.parentId === undefined ? {} : { parentId: fresh.parentId }),
          level: modelItem.level,
          outside: modelItem.outside,
          ...(fresh.item.teamValue === undefined ? {} : { teamValue: fresh.item.teamValue }),
        };
        const drop = parentDrop({
          process,
          levels: loaded.levels,
          item,
          parent: {
            id: featureId,
            type: fresh.feature.type,
            outside: feature.outside,
            ...(fresh.feature.teamValue === undefined
              ? {}
              : { teamValue: fresh.feature.teamValue }),
          },
          lane,
          teams: loaded.owners,
          sprints,
          tasks: fresh.tasks,
        });
        if (drop.refused)
          return {
            refusal:
              ids.length > 1 && !drop.refused.startsWith("#")
                ? `#${String(id)}: ${drop.refused}`
                : drop.refused,
          };
        const oldTitle =
          drop.oldParent === undefined
            ? undefined
            : loaded.snapshot.items.find((i) => i.id === drop.oldParent)?.title;
        entries.push({
          drop,
          read: {
            item: fresh.item,
            tasks: fresh.taskReads,
            teamField: owner.field,
            parentUrl:
              fresh.feature.url ||
              `https://dev.azure.com/${encodeURIComponent(c.org)}/_apis/wit/workItems/${String(featureId)}`,
            ...(oldTitle ? { oldParentTitle: oldTitle } : {}),
            newParentTitle: fresh.feature.title,
          },
        });
      }
      if (entries.length === 0)
        return { refusal: `They are all under #${String(featureId)} already.` };
      const moving = entries.filter((e) => e.drop.reparent);
      const dates =
        this.deps.dates && moving.length > 0
          ? await readParentDropManyDates(
              this.deps.dates,
              c,
              loaded,
              process,
              sprints,
              moving.map((e) => ({ id: e.drop.id, oldParent: e.drop.oldParent })),
              featureId,
            )
          : undefined;
      const only = entries[0];
      const plan =
        entries.length === 1 && staying.length === 0 && only
          ? planParentDrop(only.drop, { ...only.read, ...(dates ? { dates } : {}) })
          : planParentDropSeveral(entries, dates, staying);
      return asPlannedWrite(plan, releaseKeyOf(release));
    };
  }

  /**
   * A Parent suggestion that no drag makes (043/FR-006; FR-007, option 1), read fresh and planned: nothing asked or
   * written. The parent, its children and their Tasks are read in batches of 200.
   */
  async planParentFix(edit: ParentFixEdit): Promise<Refusal | PlannedWrite<ShiftPlan>> {
    const c = this.deps.connection();
    const loaded = this.deps.plan();
    const release = loaded?.release;
    if (!c || !loaded || !release) return { refusal: "That item is not on the board." };
    try {
      const process = await this.deps.process();
      const field = loaded.owners[0]?.field ?? "System.AreaPath";
      const text = (v: unknown): string => (typeof v === "string" ? v : "");
      const asItem = (w: BatchItem, parentId?: number): ParentFixItem => {
        const value = text(w.fields[field]);
        return {
          id: w.id,
          rev: w.rev,
          type: text(w.fields["System.WorkItemType"]),
          state: text(w.fields["System.State"]),
          iterationPath: text(w.fields[ITERATION_FIELD]),
          ...(value ? { teamValue: value } : {}),
          ...(parentId === undefined ? {} : { parentId }),
        };
      };
      const wanted =
        edit.type === "toParentIteration" ? [...edit.ids, ...edit.staying] : [...edit.ids];
      const heads = await this.read(c.org, [edit.parentId, ...wanted], { expand: "relations" });
      const byId = new Map(heads.map((w) => [w.id, w]));
      const unread = [edit.parentId, ...wanted].find((id) => !byId.has(id));
      if (unread !== undefined) return { refusal: `#${String(unread)} could not be read.` };
      const head = byId.get(edit.parentId) as BatchItem;
      const childOf = new Map<number, number>();
      const children = wanted.map((id) => {
        const w = byId.get(id) as BatchItem;
        const links = parseRelations(w.relations);
        for (const kid of links.children) childOf.set(kid, id);
        const raw = w.fields["System.Parent"];
        return asItem(w, typeof raw === "number" ? raw : links.parent);
      });
      const taskTypes = loaded.levels.task?.types ?? [];
      const kids = await this.read(c.org, [...childOf.keys()], {
        fields: [...CHILD_FIELDS, field],
      });
      const tasks = kids
        .filter((w) => includesName(taskTypes, text(w.fields["System.WorkItemType"])))
        .map((w) => asItem(w, childOf.get(w.id)));
      const childName = loaded.levels.task?.name;
      const read = {
        process,
        parent: { ...asItem(head), title: text(head.fields["System.Title"]) },
        children,
        tasks,
        ...(childName ? { childName } : {}),
      };
      if (edit.type === "teamValue")
        return asPlannedWrite(
          planTeamValueFix({ ...read, teams: loaded.owners }),
          releaseKeyOf(release),
        );
      const sprints = planSprints(loaded);
      const onPlan = edit.ids.find((id) => loaded.model.items.some((i) => i.id === id));
      const dates =
        this.deps.dates && onPlan !== undefined
          ? await readMoveDates(this.deps.dates, c, loaded, process, sprints, onPlan)
          : undefined;
      return asPlannedWrite(
        planIterationFix({
          ...read,
          inRelease: inReleaseShown(release, sprints),
          ...(dates ? { dates } : {}),
        }),
        releaseKeyOf(release),
      );
    } catch (e) {
      return { refusal: messageOf(e) };
    }
  }

  /**
   * PBIs given to a person and/or a sprint (035/FR-015, plan kind `assign`): checked again here on the plan on
   * screen (a PBI of the board, the sprint one of its team's, not projected), read fresh (assignee, sprint, revision),
   * then the dialog asks; `confirm` writes. Tasks are not touched.
   */
  async assignDrop(ids: readonly number[], person?: string, sprint?: string): Promise<void> {
    if (this.busy) return this.refuse(WAIT);
    await this.askPlanned(this.checkAssign(ids, person, sprint));
  }

  /** The assignment of `assignDrop`, read fresh and planned: nothing asked or written. */
  async planAssignDrop(
    ids: readonly number[],
    person?: string,
    sprint?: string,
  ): Promise<Refusal | PlannedWrite<ShiftPlan>> {
    return this.planned(this.checkAssign(ids, person, sprint));
  }

  private checkAssign(
    ids: readonly number[],
    person?: string,
    sprint?: string,
  ): Refusal | (() => Promise<Refusal | PlannedWrite<ShiftPlan>>) {
    const c = this.deps.connection();
    const loaded = this.deps.plan();
    const release = loaded?.release;
    if (!c || !loaded || !release || ids.length === 0)
      return { refusal: "That item is not on the board." };
    if (!person && !sprint) return { refusal: "Nothing to assign." };
    if (this.deps.capacity && this.deps.capacity()?.mode !== "pbiEstimates")
      return { refusal: "Assigning needs the PBI estimates mode." };
    const sprints = planSprints(loaded);
    let target: TeamSprint | undefined;
    for (const id of ids) {
      const item = loaded.snapshot.items.find((i) => i.id === id);
      const model = loaded.model.items.find((i) => i.id === id);
      if (!item || !model || model.outside)
        return { refusal: `#${String(id)}: It is not on the plan: refresh it.` };
      if (item.level !== "requirement" && item.level !== "bug")
        return { refusal: `#${String(id)}: Only requirements and bugs can be assigned.` };
      if (sprint) {
        const found = sprints.find(
          (sp) =>
            (samePath(sp.path, sprint) ||
              pathName(sp.path).toLowerCase() === pathName(sprint).toLowerCase()) &&
            (item.lane === undefined || sp.team === item.lane),
        );
        if (!found || found.projected)
          return { refusal: `#${String(id)}: That is not a sprint of its team.` };
        target = found;
      }
    }
    return async () => {
      const process = await this.deps.process();
      const read = await this.read(c.org, ids, {
        fields: [ASSIGNEE_FIELD, ITERATION_FIELD, "System.WorkItemType", "System.State"],
      });
      const byId = new Map(read.map((w) => [w.id, w]));
      const items: AssignRead[] = [];
      const names = new Map<string, string>();
      for (const id of ids) {
        const w = byId.get(id);
        if (!w) return { refusal: `#${String(id)} could not be read.` };
        const assignee = identityOf(w.fields[ASSIGNEE_FIELD]);
        const name = displayOf(w.fields[ASSIGNEE_FIELD]);
        if (assignee && name) names.set(assignee, name);
        const path = w.fields[ITERATION_FIELD];
        const type = w.fields["System.WorkItemType"];
        const state = w.fields["System.State"];
        const st = typeof state === "string" ? state : "";
        items.push({
          id,
          rev: w.rev,
          ...(assignee ? { assignee } : {}),
          iterationPath: typeof path === "string" ? path : "",
          state: st,
          started: classify(process, typeof type === "string" ? type : "", st) !== "Proposed",
        });
      }
      const capacity: { sprint: string; meter: Meter; estimate?: number }[] = [];
      if (person && this.deps.meters) {
        const per = new Map<string, { team: string; estimate: number; known: boolean }>();
        for (const it of items) {
          const team = loaded.snapshot.items.find((i) => i.id === it.id)?.lane;
          const path = target?.path ?? it.iterationPath;
          if (!team || !path) continue;
          const key = `${team}|${path}`;
          const got = per.get(key) ?? { team, estimate: 0, known: false };
          const est = this.deps.estimateOf?.(it.id);
          if (est !== undefined) {
            got.estimate += est;
            got.known = true;
          }
          per.set(key, got);
        }
        for (const [key, v] of per) {
          const path = key.slice(v.team.length + 1);
          const meter = this.deps.meters(person, v.team, path);
          if (meter)
            capacity.push({ sprint: path, meter, ...(v.known ? { estimate: v.estimate } : {}) });
        }
      }
      // The board's lanes are keyed by identity id: the write takes the sign-in name, the dialog the name.
      const who = person ? this.deps.personOf?.(person) : undefined;
      const to = who?.signIn ?? person;
      const plan = planAssign({
        items,
        ...(to ? { to } : {}),
        ...(who?.name ? { toName: who.name } : {}),
        ...(capacity.length ? { capacity } : {}),
        nameOf: (signIn) => names.get(signIn) ?? signIn,
        ...(target ? { sprint: { path: target.path, name: target.name } } : {}),
      });
      return asPlannedWrite(plan, releaseKeyOf(release));
    };
  }

  /** The dialog of a checked drop: the busy flag is held while it reads. */
  private async askPlanned(
    checked: Refusal | (() => Promise<Refusal | PlannedWrite<ShiftPlan>>),
  ): Promise<void> {
    if (typeof checked !== "function") return this.refuse(checked.refusal);
    this.running = true;
    try {
      const planned = await checked();
      if ("refusal" in planned) return this.refuse(planned.refusal);
      await this.ask(planned.plan, planned.key);
    } catch (e) {
      this.refuse(messageOf(e));
    } finally {
      this.running = false;
    }
  }

  /** A checked drop's plan for a caller that asks and writes itself. */
  private async planned(
    checked: Refusal | (() => Promise<Refusal | PlannedWrite<ShiftPlan>>),
  ): Promise<Refusal | PlannedWrite<ShiftPlan>> {
    if (typeof checked !== "function") return checked;
    try {
      return await checked();
    } catch (e) {
      return { refusal: messageOf(e) };
    }
  }

  /**
   * Writes a plan made by a `plan…` method, if it is still the one of `signature` (`writeSignature`); no dialog.
   * `title`: the title of the change group, else the plan's.
   */
  async writePlan(planned: PlannedWrite, signature: string, title?: string): Promise<WriteOutcome> {
    if (this.busy) return { status: "refused", refusal: WAIT };
    if (writeSignature(planned.plan) !== signature) return { status: "changed" };
    this.running = true;
    try {
      const plan = title === undefined ? planned.plan : { ...planned.plan, title };
      const group = await this.execute({ ...planned, plan });
      return group === undefined ? { status: "failed" } : { status: "written", group };
    } catch (e) {
      this.refuse(messageOf(e));
      return { status: "failed" };
    } finally {
      this.running = false;
    }
  }

  /**
   * The estimate of a PBI edited on its card (035/FR-016, plan kind `estimate`): the field is the capacity
   * setting's (else the Effort role's); the item is read fresh and `test /rev` guards the write. No dialog.
   */
  async writeEstimate(id: number, value: number | null): Promise<void> {
    if (this.busy) return this.refuse(WAIT);
    const c = this.deps.connection();
    const loaded = this.deps.plan();
    const release = loaded?.release;
    if (!c || !loaded || !release) return this.refuse("Not connected.");
    const item = loaded.snapshot.items.find((i) => i.id === id);
    if (!item || (item.level !== "requirement" && item.level !== "bug"))
      return this.refuse(`#${String(id)}: Only requirements and bugs have an estimate.`);
    const field = this.deps.capacity?.()?.estimateField;
    if (!field) return this.refuse("No estimate field is set.");
    this.running = true;
    try {
      const [w] = await this.read(c.org, [id], { fields: [field] });
      if (!w) return this.refuse(`#${String(id)} could not be read.`);
      const raw = w.fields[field];
      const old = typeof raw === "number" && Number.isFinite(raw) ? raw : undefined;
      const plan = planEstimate({
        id,
        rev: w.rev,
        field,
        ...(old === undefined ? {} : { old }),
        value,
      });
      if (plan.refusal || plan.steps.length === 0)
        return this.refuse(plan.refusal ?? "Nothing to write.");
      await this.execute({ plan, key: releaseKeyOf(release), moves: [] });
    } catch (e) {
      this.refuse(messageOf(e));
    } finally {
      this.running = false;
    }
  }

  /** Puts a planned group to the dialog (always asked); a refusal or an empty plan is shown instead. */
  private async ask(plan: ShiftPlan, key: string): Promise<void> {
    if (plan.refusal || !plan.dialog) return this.refuse(plan.refusal ?? "Nothing to write.");
    const moves = movesOf(plan);
    if (this.cancelled) return;
    this.awaiting = { plan, key, moves };
    this.deps.post({
      type: "moveDialog",
      dialog: {
        itemId: plan.dialog.itemId,
        title: plan.dialog.title,
        lines: plan.dialog.lines,
        staying: plan.dialog.staying,
      },
    });
  }

  /**
   * Several picked cards dropped on a day (033/FR-010): the sprint of each is found again here (`checkGroupDrop`) on
   * a fresh read of the items and their Tasks (two batched reads), one refusal refuses all, then the dialog asks.
   */
  async dropSeveral(ids: readonly number[], day: Day, replay?: Replay): Promise<void> {
    if (this.busy) return this.refuse(WAIT);
    const c = this.deps.connection();
    const loaded = this.deps.plan();
    const release = loaded?.release;
    if (!c || !loaded || !release || ids.length === 0)
      return this.refuse("That item is not on the board.");
    const current = planSprints(loaded);
    const sprints = replay?.sprints ?? current;
    const canCreate = !replay && this.deps.sprints !== undefined;
    const known = new Map<number, GroupItem>();
    for (const id of ids) {
      const item = loaded.snapshot.items.find((i) => i.id === id);
      const model = loaded.model.items.find((i) => i.id === id);
      if (!item || !model || model.outside || item.lane === undefined)
        return this.refuse(`#${String(id)}: It is not on the plan: refresh it.`);
      if (item.level !== "requirement" && item.level !== "bug")
        return this.refuse(`#${String(id)}: Only requirements and bugs can be moved.`);
      known.set(id, { id, lane: item.lane, iterationPath: item.iterationPath });
    }
    const early = checkGroupDrop(ids, known, sprints, day);
    const earlyRefusal = replay && early.needs ? NEEDS_MORE : groupRefusal(early, canCreate);
    if (earlyRefusal) return this.refuse(earlyRefusal);
    let toCreate: WaitingMove | undefined;
    this.running = true;
    try {
      const process = await this.deps.process();
      const reads = await this.readMoves(c, loaded, ids);
      if (typeof reads === "string") return this.refuse(reads);
      // The drop again on the fresh sprints of the items.
      const fresh = new Map<number, GroupItem>(
        [...known].map(([id, g]) => [
          id,
          { ...g, iterationPath: reads.get(id)?.item.iterationPath ?? g.iterationPath },
        ]),
      );
      const group = checkGroupDrop(ids, fresh, sprints, day);
      const { needs } = group;
      const refusal = replay && needs ? NEEDS_MORE : groupRefusal(group, canCreate);
      if (refusal) return this.refuse(refusal);
      const moves = group.moves.map(({ item, sprint: located }) => {
        const sprint = asPlanned(current, located);
        const read = reads.get(item.id) as { item: MoveItem; tasks: MoveTask[] };
        return {
          process,
          item: read.item,
          tasks: read.tasks,
          target: {
            path: sprint.path,
            name: sprint.name,
            days: placeOfSprint(sprint),
          },
          ...(loaded.levels.task?.name ? { childName: loaded.levels.task.name } : {}),
        };
      });
      const dates =
        this.deps.dates && !needs
          ? await readSeveralDates(
              this.deps.dates,
              c,
              loaded,
              process,
              current,
              moves.map((m) => m.item.id),
            )
          : undefined;
      const plan = planSeveral({
        moves,
        stays: group.stays.map((s) => ({ id: s.id, why: "already in that sprint" })),
        ...(dates ? { dates } : {}),
      });
      if (this.lockedOut(replay)) return;
      if (needs) {
        if (plan.refusal) return this.refuse(plan.refusal);
        if (this.cancelled) return;
        const lands = group.moves.flatMap(({ item, sprint }) =>
          sprint.projected && sprint.cadence
            ? [{ team: item.lane, start: sprint.cadence.start }]
            : [],
        );
        toCreate = this.waitFor({ connection: c, release, sprints }, needs, lands, (next) =>
          this.dropSeveral(ids, day, next),
        );
      } else await this.ask(plan, releaseKeyOf(release));
    } catch (e) {
      this.refuse(messageOf(e));
    } finally {
      this.running = false;
    }
    if (toCreate) await this.deps.sprints?.openForMove(toCreate);
  }

  /** The picked items and their child Tasks, read just before the move: two batched reads for all of them. */
  private async readMoves(
    c: Connection,
    loaded: LoadedPlan,
    ids: readonly number[],
  ): Promise<Map<number, { item: MoveItem; tasks: MoveTask[] }> | string> {
    const heads = await this.read(c.org, [...ids], { expand: "relations" });
    const text = (f: Record<string, unknown>, name: string): string => {
      const v = f[name];
      return typeof v === "string" ? v : "";
    };
    const read = (w: { id: number; rev: number; fields: Record<string, unknown> }): MoveItem => ({
      id: w.id,
      rev: w.rev,
      type: text(w.fields, "System.WorkItemType"),
      state: text(w.fields, "System.State"),
      iterationPath: text(w.fields, ITERATION_FIELD),
    });
    const out = new Map<number, { item: MoveItem; tasks: MoveTask[] }>();
    const owner = new Map<number, number>();
    for (const id of ids) {
      const w = heads.find((h) => h.id === id);
      if (!w) return `#${String(id)} could not be read.`;
      out.set(id, { item: read(w), tasks: [] });
      for (const r of w.relations ?? []) {
        const kid = r.rel === "System.LinkTypes.Hierarchy-Forward" ? idOf(r.url) : undefined;
        if (kid !== undefined) owner.set(kid, id);
      }
    }
    const children = await this.read(c.org, [...owner.keys()], {
      fields: CHILD_FIELDS,
    });
    const taskTypes = (loaded.levels.task?.types ?? []).map((t) => t.toLowerCase());
    for (const w of children) {
      if (!taskTypes.includes(text(w.fields, "System.WorkItemType").toLowerCase())) continue;
      out
        .get(owner.get(w.id) as number)
        ?.tasks.push({ ...read(w), title: text(w.fields, "System.Title") });
    }
    return out;
  }

  /** The item (with its relations), its Tasks and the Feature, read just before the drop. */
  private async readParentDrop(
    c: Connection,
    loaded: LoadedPlan,
    id: number,
    featureId: number,
    teamField: string,
    featureRead?: ParentFeature,
  ): Promise<
    | {
        item: ParentDropRead["item"];
        parentId: number | undefined;
        feature: ParentFeature;
        tasks: ParentDropTask[];
        taskReads: Map<number, MoveItem & { teamValue?: string }>;
      }
    | string
  > {
    const [head] = await this.read(c.org, [id], { expand: "relations" });
    if (!head) return `#${String(id)} could not be read.`;
    const text = (f: Record<string, unknown>, name: string): string => {
      const v = f[name];
      return typeof v === "string" ? v : "";
    };
    let feature = featureRead;
    if (!feature) {
      const [parent] = await this.read(c.org, [featureId], {
        fields: ["System.Title", "System.WorkItemType", teamField],
      });
      if (!parent) return `#${String(featureId)} could not be read.`;
      const v = text(parent.fields, teamField);
      feature = {
        type: text(parent.fields, "System.WorkItemType"),
        title: text(parent.fields, "System.Title"),
        url: parent.url,
        ...(v ? { teamValue: v } : {}),
      };
    }
    const teamValue = (f: Record<string, unknown>): { teamValue?: string } => {
      const v = text(f, teamField);
      return v ? { teamValue: v } : {};
    };
    const relations = head.relations ?? [];
    const reverse = relations.flatMap((r, index) =>
      r.rel === HIERARCHY_REVERSE ? [{ index, id: idOf(r.url) }] : [],
    );
    const link = reverse[0];
    const childIds = relations
      .filter((r) => r.rel === "System.LinkTypes.Hierarchy-Forward")
      .flatMap((r) => idOf(r.url) ?? []);
    const children = await this.read(c.org, childIds, {
      fields: [...CHILD_FIELDS, teamField],
    });
    const taskTypes = (loaded.levels.task?.types ?? []).map((t) => t.toLowerCase());
    const tasks: ParentDropTask[] = [];
    const taskReads = new Map<number, MoveItem & { teamValue?: string }>();
    for (const w of children) {
      const type = text(w.fields, "System.WorkItemType");
      if (!taskTypes.includes(type.toLowerCase())) continue;
      const read = {
        id: w.id,
        rev: w.rev,
        type,
        state: text(w.fields, "System.State"),
        iterationPath: text(w.fields, ITERATION_FIELD),
        ...teamValue(w.fields),
      };
      taskReads.set(w.id, read);
      tasks.push({ ...read, parentId: id });
    }
    return {
      item: {
        id,
        rev: head.rev,
        type: text(head.fields, "System.WorkItemType"),
        state: text(head.fields, "System.State"),
        iterationPath: text(head.fields, ITERATION_FIELD),
        title: text(head.fields, "System.Title"),
        ...teamValue(head.fields),
        ...(link ? { relationIndex: link.index } : {}),
      },
      parentId: link?.id,
      feature,
      tasks,
      taskReads,
    };
  }

  /** The Feature's requirements and bugs of the lane and the Tasks of the unstarted ones, read just before the shift. */
  private async readShift(
    c: Connection,
    loaded: LoadedPlan,
    process: ProcessModel,
    featureId: number,
    lane: string,
  ): Promise<{ items: ShiftItem[]; tasks: ShiftTask[]; read: Map<number, MoveItem> } | string> {
    const known = loaded.model.items.filter(
      (i) =>
        !i.outside &&
        i.parentId === featureId &&
        i.team === lane &&
        (i.level === "requirement" || i.level === "bug"),
    );
    const heads = await this.read(
      c.org,
      known.map((i) => i.id),
      { expand: "relations" },
    );
    const text = (f: Record<string, unknown>, name: string): string => {
      const v = f[name];
      return typeof v === "string" ? v : "";
    };
    const read = new Map<number, MoveItem>();
    const items: ShiftItem[] = [];
    const childOf = new Map<number, number>();
    for (const i of known) {
      const w = heads.find((h) => h.id === i.id);
      if (!w) return `#${String(i.id)} could not be read.`;
      const item = {
        id: w.id,
        rev: w.rev,
        type: text(w.fields, "System.WorkItemType") || i.type,
        state: text(w.fields, "System.State") || i.state,
        iterationPath: text(w.fields, ITERATION_FIELD),
      };
      read.set(w.id, item);
      items.push({ ...i, type: item.type, state: item.state, iterationPath: item.iterationPath });
      if (classify(process, item.type, item.state) !== "Proposed") continue;
      for (const r of w.relations ?? []) {
        const kid = r.rel === "System.LinkTypes.Hierarchy-Forward" ? idOf(r.url) : undefined;
        if (kid !== undefined) childOf.set(kid, w.id);
      }
    }
    const taskTypes = (loaded.levels.task?.types ?? []).map((t) => t.toLowerCase());
    const children = await this.read(c.org, [...childOf.keys()], {
      fields: CHILD_FIELDS,
    });
    const tasks: ShiftTask[] = [];
    for (const w of children) {
      const type = text(w.fields, "System.WorkItemType");
      if (!taskTypes.includes(type.toLowerCase())) continue;
      tasks.push({
        id: w.id,
        type,
        state: text(w.fields, "System.State"),
        parentId: childOf.get(w.id) as number,
      });
      read.set(w.id, {
        id: w.id,
        rev: w.rev,
        type,
        state: text(w.fields, "System.State"),
        iterationPath: text(w.fields, ITERATION_FIELD),
      });
    }
    return { items, tasks, read };
  }

  async confirm(): Promise<void> {
    const waiting = this.awaiting;
    if (!waiting || this.running) return;
    this.awaiting = undefined;
    this.deps.post({ type: "moveDialog", dialog: null });
    this.running = true;
    try {
      await this.execute(waiting);
    } finally {
      this.running = false;
    }
  }

  /** Closes the dialog that waits, or keeps the one being prepared from opening; a write runs on. */
  cancel(): void {
    if (this.running) this.cancelled = true;
    if (!this.awaiting) return;
    this.awaiting = undefined;
    this.deps.post({ type: "moveDialog", dialog: null });
  }

  /** The Features and Epics whose dates differ from the derived ones, read fresh (033/FR-004); none without the setting. */
  async mismatches(): Promise<DateMismatches | undefined> {
    const c = this.deps.connection();
    const loaded = this.deps.plan();
    if (!c || !loaded || !this.deps.dates) return undefined;
    // From the loaded plan: no request (033/FR-012).
    const list = await planSyncItems(
      this.deps.dates,
      loaded,
      await this.deps.process(),
      planSprints(loaded),
    );
    this.syncList = list;
    return this.mismatchesOf(list, loaded);
  }

  private mismatchesOf(list: SyncItem[], loaded: LoadedPlan, changed = false): DateMismatches {
    const levelOf = new Map(loaded.model.items.map((i) => [i.id, i.level]));
    return {
      type: "dateMismatches",
      features: list.filter((i) => levelOf.get(i.id) === "card").length,
      epics: list.filter((i) => levelOf.get(i.id) === "group").length,
      items: list.map(({ id, type, title, text }) => ({ id, type, title, text })),
      ...(changed ? { changed: true as const } : {}),
    };
  }

  /** "Sync dates" / "Show them": the list of the loaded plan again (no read). */
  async syncDates(): Promise<void> {
    if (this.busy) return this.refuse(WAIT);
    try {
      const m = await this.mismatches();
      if (m) this.deps.post(m);
    } catch (e) {
      this.refuse(messageOf(e));
    }
  }

  /** The confirmed sync: a fresh read and plan; a list that differs is sent back and nothing is written. */
  async confirmSync(): Promise<void> {
    if (this.busy) return this.refuse(WAIT);
    const c = this.deps.connection();
    const loaded = this.deps.plan();
    if (!c || !loaded?.release || !this.deps.dates) return this.refuse("Not connected.");
    this.running = true;
    this.stopSync = false;
    try {
      if (this.syncList.length === 0) return;
      const list = await readSyncItems(
        this.deps.dates,
        c,
        loaded,
        await this.deps.process(),
        planSprints(loaded),
        this.syncList.map((i) => i.id),
      );
      if (!sameList(this.syncList, list)) {
        this.syncList = list;
        this.deps.post(this.mismatchesOf(list, loaded, true));
        return;
      }
      if (list.length === 0) return;
      const plan = planSync(list);
      // Every changed field of an item goes to the log, not only the first.
      plan.steps = plan.steps.map((step, i) => ({ ...step, lines: list[i]!.lines }));
      await this.execute({ plan, key: releaseKeyOf(loaded.release), moves: [], cancellable: true });
    } catch (e) {
      this.refuse(messageOf(e));
    } finally {
      this.running = false;
    }
  }

  /** Cancel: the write stops after the current item; the group so far stays undoable. */
  cancelSync(): void {
    this.stopSync = true;
  }

  /** The item and its child Tasks, read just before the move (never from the plan on screen). */
  private async readMove(
    c: Connection,
    loaded: LoadedPlan,
    id: number,
  ): Promise<{ item: MoveItem; tasks: MoveTask[] } | undefined> {
    const [head] = await this.read(c.org, [id], { expand: "relations" });
    if (!head) return undefined;
    const childIds = (head.relations ?? [])
      .filter((r) => r.rel === "System.LinkTypes.Hierarchy-Forward")
      .flatMap((r) => idOf(r.url) ?? []);
    const children = await this.read(c.org, childIds, { fields: CHILD_FIELDS });
    const tasks = (loaded.levels.task?.types ?? []).map((t) => t.toLowerCase());
    const text = (f: Record<string, unknown>, name: string): string => {
      const v = f[name];
      return typeof v === "string" ? v : "";
    };
    const read = (w: { id: number; rev: number; fields: Record<string, unknown> }): MoveItem => ({
      id: w.id,
      rev: w.rev,
      type: text(w.fields, "System.WorkItemType"),
      state: text(w.fields, "System.State"),
      iterationPath: text(w.fields, ITERATION_FIELD),
    });
    return {
      item: read(head),
      tasks: children
        .filter((w) => tasks.includes(text(w.fields, "System.WorkItemType").toLowerCase()))
        .map((w) => ({ ...read(w), title: text(w.fields, "System.Title") })),
    };
  }

  /**
   * Runs the steps in order; the caller holds `running`. A step that fails stops the rest.
   * Returns the group of a complete write.
   */
  private async execute(work: Awaiting): Promise<string | undefined> {
    const c = this.deps.connection();
    if (!c) {
      this.refuse("Not connected.");
      return undefined;
    }
    const { plan, key } = work;
    const id = this.deps.newId?.() ?? `${String(this.now())}-${String(++this.seq)}`;
    let group = newGroup(id, this.now(), plan.title);
    let info = writingOf(plan, work.moves);
    this.deps.post({ type: "pending", ids: [...pendingIds(info)] });
    this.deps.post({ type: "writeProgress", group: id, done: 0, total: info.total });
    let error: string | undefined;
    try {
      for (const step of plan.steps) {
        if (work.cancellable && this.stopSync) break;
        const result = await withFeature(FEATURE, () =>
          this.patch(c.org, step.request.id, step.request.ops),
        );
        if (!result.ok) {
          error =
            result.error.kind === "conflict"
              ? conflictLine(step.request.id)
              : `#${String(step.request.id)}: ${result.error.message}`;
          break;
        }
        for (const line of linesOf(step))
          group = withLine(group, { ...line, rev: result.item.rev });
        await this.save(key, group);
        info = advance(info);
        this.deps.post({ type: "pending", ids: [...pendingIds(info)] });
        this.deps.post({ type: "writeProgress", group: id, done: info.done, total: info.total });
      }
    } catch (e) {
      error = messageOf(e);
    }
    if (error) {
      group = failGroup(group, error);
      if (group.lines.length > 0) await this.save(key, group);
      this.refuse(error);
    }
    this.deps.post({ type: "pending", ids: [] });
    await this.deps.reload();
    return error === undefined ? id : undefined;
  }

  /**
   * A link edit of the page (034, plan kind `link`): checked again here (itself, outside the plan, already there,
   * cycle), the patched item read fresh with its relations, one PATCH (`test /rev`, remove by the fresh index, add).
   * A link that is gone, or any refusal, writes nothing and is shown as an error. The model is patched in place.
   */
  async writeLink(edit: LinkEdit): Promise<void> {
    if (this.busy) return this.refuse(WAIT);
    const c = this.deps.connection();
    const loaded = this.deps.plan();
    const release = loaded?.release;
    if (!c || !loaded || !release) return this.refuse("Not connected.");
    if (!edit.add && !edit.remove) return this.refuse("Nothing to write.");
    const items = loaded.model.items;
    if (edit.add) {
      const [x, y] = endsOf(edit.add);
      const inPlan = (id: number): boolean => items.some((i) => i.id === id && !i.outside);
      if (!inPlan(x) || !inPlan(y)) return this.refuse("A link joins two cards of the plan.");
      // A conversion to the same kind (a duplicate turned round) is not "already there": its old end goes in the same PATCH.
      const check =
        edit.remove?.kind === edit.add.kind
          ? checkLinkEnds(items, x, y)
          : checkNewLink(items, edit.add);
      if (!check.ok) return this.refuse(check.reason);
    }
    this.running = true;
    let pending = false;
    try {
      const [head] = await this.read(c.org, [edit.patched], {
        expand: "relations",
      });
      if (!head) return this.refuse(`#${String(edit.patched)} could not be read.`);
      const planned = linkEditOps(
        edit,
        { rev: head.rev ?? 0, relations: head.relations ?? [] },
        (id) => itemUrlOf(c.org, id),
      );
      if ("error" in planned) {
        // The link is gone or changed since the load: nothing written, the plan read again (FR-004).
        this.refuse(planned.error);
        await this.deps.reload();
        return;
      }
      const key = releaseKeyOf(release);
      const id = this.deps.newId?.() ?? `${String(this.now())}-${String(++this.seq)}`;
      let group = newGroup(id, this.now(), describeEdit(edit));
      pending = true;
      this.deps.post({ type: "pending", ids: editEnds(edit) });
      this.deps.post({ type: "writeProgress", group: id, done: 0, total: 1 });
      const result = await withFeature(FEATURE, () => this.patch(c.org, edit.patched, planned.ops));
      if (!result.ok) {
        this.refuse(
          result.error.kind === "conflict"
            ? conflictLine(edit.patched)
            : `#${String(edit.patched)}: ${result.error.message}`,
        );
        return;
      }
      group = withLine(group, {
        id: edit.patched,
        field: "Link",
        old: edit.remove ? describeLink(edit.remove) : "",
        new: edit.add ? describeLink(edit.add) : "",
        // The answer's revision: a link-only write does not raise it (API-WI-26), so never rev + 1.
        rev: result.item.rev,
        link: {
          ...(edit.remove ? { removed: edit.remove } : {}),
          ...(edit.add ? { added: edit.add } : {}),
        },
      });
      await this.save(key, group);
      this.deps.post({ type: "writeProgress", group: id, done: 1, total: 1 });
      await this.changedLinks(edit);
    } catch (e) {
      this.refuse(messageOf(e));
    } finally {
      if (pending) this.deps.post({ type: "pending", ids: [] });
      this.running = false;
    }
  }

  /** After a link write or undo: the model patched in place (no reload), or the plan read again without that hook. */
  private async changedLinks(edit: LinkEdit): Promise<void> {
    if (this.deps.applyLinkEdit) this.deps.applyLinkEdit(edit);
    else await this.deps.reload();
  }

  /**
   * Puts a group back: one PATCH per item, tested against the revision of our own write (FR-014). The copies the
   * group created come last, newest first, and are set to Removed, never deleted (041/FR-015).
   */
  async undo(groupId: string): Promise<void> {
    if (this.deps.sprints?.owns(groupId)) return this.deps.sprints.undo(groupId);
    if (this.busy) return this.refuse(WAIT);
    const c = this.deps.connection();
    const release = this.deps.plan()?.release;
    if (!c || !release) return this.refuse("Not connected.");
    const key = releaseKeyOf(release);
    const group = this.changes().find((g) => g.id === groupId);
    if (!group) return this.refuse("That change is no longer in the log.");
    const writes = planUndo(group);
    const copies = planCopyUndo(group);
    if (writes.length === 0 && copies.length === 0) return;
    this.running = true;
    const outcomes: UndoOutcome[] = [];
    const undone: LinkEdit[] = [];
    try {
      this.deps.post({ type: "pending", ids: [...writes, ...copies].map((w) => w.id) });
      for (const w of writes) {
        try {
          let ops = w.ops;
          if (w.link) {
            // The link's relation index is resolved again from a fresh read; gone or replaced is a conflict.
            const [now] = await this.read(c.org, [w.id], {
              expand: "relations",
            });
            const resolved = now
              ? linkUndoOps(w, now.relations ?? [], (id) => itemUrlOf(c.org, id))
              : undefined;
            if (!resolved) {
              outcomes.push({ id: w.id, result: "conflict" });
              continue;
            }
            ops = resolved;
          } else if (w.assign) {
            // The assignee must still be the one we set, at the revision our write left: read fresh.
            const [now] = await this.read(c.org, [w.id], {
              fields: [ASSIGNEE_FIELD],
            });
            const assignee = now ? identityOf(now.fields[ASSIGNEE_FIELD]) : undefined;
            const resolved = now
              ? assignUndoOps(w, { rev: now.rev, ...(assignee ? { assignee } : {}) })
              : undefined;
            if (!resolved) {
              outcomes.push({ id: w.id, result: "conflict" });
              continue;
            }
            ops = resolved;
          } else if (w.relation) {
            // The old parent's relation index is resolved again from a fresh read, never from the log.
            const [now] = await this.read(c.org, [w.id], {
              expand: "relations",
            });
            const resolved = now ? relationOps(w, now.relations ?? []) : undefined;
            if (!resolved) {
              outcomes.push({ id: w.id, result: "conflict" });
              continue;
            }
            ops = resolved;
          }
          // The writer tests the revision of the row held, which a read may have raised since our write. Not for a
          // link: it was resolved on the fresh read, and a later edit of the item does not block it (034/FR-007).
          if (!w.link && this.heldRev(c.org, w.id) > w.rev) {
            outcomes.push({ id: w.id, result: "conflict" });
            continue;
          }
          const result = await withFeature(FEATURE, () => this.patch(c.org, w.id, ops));
          if (result.ok && w.link) undone.push(w.link);
          outcomes.push(
            result.ok
              ? { id: w.id, result: "ok" }
              : result.error.kind === "conflict"
                ? { id: w.id, result: "conflict" }
                : { id: w.id, result: "refused", message: result.error.message },
          );
        } catch (e) {
          outcomes.push({ id: w.id, result: "refused", message: messageOf(e) });
        }
      }
      const setAside = new Set<number>();
      for (const copy of copies) {
        const outcome = await this.undoCopy(c.org, copy, setAside);
        if (outcome.result === "ok") setAside.add(copy.id);
        outcomes.push(outcome);
      }
      const after = afterUndo(group, outcomes);
      await this.save(key, after);
      if (after.error) this.refuse(after.error);
      this.deps.post({ type: "pending", ids: [] });
      if (copies.length === 0 && writes.every((w) => w.link) && this.deps.applyLinkEdit)
        for (const edit of undone) this.deps.applyLinkEdit(edit);
      else await this.deps.reload();
    } finally {
      this.running = false;
    }
  }

  /**
   * One created copy, read fresh with its links and set to its type's Removed state when it may be (041/FR-015).
   * A child already Removed does not count, whoever set it (so an undo can be run again); one that cannot be read does.
   */
  private async undoCopy(
    org: string,
    copy: CopyUndo,
    setAside: ReadonlySet<number>,
  ): Promise<UndoOutcome> {
    const { id } = copy;
    try {
      const process = await this.deps.process();
      const removedState = removedStateOf(process, copy.type);
      if (removedState === undefined) return { id, result: "kept", reason: "noRemovedState" };
      const [now] = await this.read(org, [id], { expand: "relations" });
      if (!now) return { id, result: "refused", message: "it could not be read." };
      const relations = now.relations ?? [];
      const gone = new Set(setAside);
      const children = relations.flatMap((r) => {
        const child = r.rel === HIERARCHY_FORWARD ? idOf(r.url) : undefined;
        return child === undefined || gone.has(child) ? [] : [child];
      });
      if (children.length > 0) {
        const read = await this.read(org, children, {
          fields: ["System.WorkItemType", "System.State"],
        });
        for (const child of read) {
          const type = String(child.fields["System.WorkItemType"]);
          const state = String(child.fields["System.State"]);
          if (isRemoved(classify(process, type, state))) gone.add(child.id);
        }
      }
      const planned = copyUndoOps(copy, { rev: now.rev, relations }, removedState, gone);
      if ("kept" in planned) return { id, result: "kept", reason: planned.kept };
      const result = await withFeature(FEATURE, () => this.patch(org, id, planned.ops));
      if (result.ok) return { id, result: "ok" };
      return result.error.kind === "conflict"
        ? { id, result: "conflict" }
        : { id, result: "refused", message: result.error.message };
    } catch (e) {
      return { id, result: "refused", message: messageOf(e) };
    }
  }
}
