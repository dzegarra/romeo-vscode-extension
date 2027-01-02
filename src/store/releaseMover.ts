import type { BatchItem, BatchShape } from "../azdo/batch";
import {
  createItem,
  iterationTree,
  typeFields,
  type TypeFieldInfo,
  type UpdateStateResult,
} from "../azdo/endpoints/wit";
import { queryIds } from "../azdo/endpoints/wiql";
import { withFeature } from "../azdo/feature";
import type { Gateway } from "../azdo/gateway";
import { parseRelations } from "../core/links/parseRelations";
import { failGroup, newGroup, withLine } from "../core/planner/changes";
import { dayOfDate, dayToIso, type Day } from "../core/planner/dates";
import { levelNames, plannerLevelOfType } from "../core/planner/levels";
import { HIERARCHY_REVERSE, ITERATION_FIELD } from "../core/planner/move";
import type { PlannerTeam } from "../core/planner/model";
import { quote, removedStates } from "../core/planner/query";
import { toIterationTree, type IterationNode, type Release } from "../core/planner/release";
import {
  readCandidates,
  readFamily,
  type FamilyItem,
  type PartCandidate,
} from "../core/planner/releaseFamily";
import {
  planRelease,
  type ReleaseChoices,
  type ReleaseDates,
  type ReleaseFamily,
  type ReleaseStep,
  type WaitingItem,
} from "../core/planner/releaseMove";
import { inReleaseShown, releaseTargets, type TargetRow } from "../core/planner/releaseTargets";
import { pathName, type JsonPatchOp } from "../core/planner/writes";
import type { ProcessModel } from "../core/process/model";
import { includesName } from "../core/process/names";
import { samePath } from "../core/sprints/paths";
import type { ChangeGroup, ChangeLine, PlannerHostMessage } from "../webview/plannerProtocol";
import type { Connection } from "./connectionStore";
import { QueryCache } from "./data/queryCache";
import { readReleaseDates, type PlannerDatesDeps } from "./plannerDates";
import type { LoadedPlan } from "./plannerStore";
import { releaseKeyOf } from "./plannerWriter";

// Moving a Feature or an Epic to another release, and splitting a Feature (041, FR-003, FR-012 to FR-014): the
// family and the possible parts are read for the page; on confirm everything is read and planned again, and
// written only if the plan is the one the dialog showed. One write at a time, each recorded in the change log
// as soon as it is answered. The busy flag, the log, the reads and the patches are the planner writer's. No
// `vscode` import.

const FEATURE = "releasePlanner";
const AREA_FIELD = "System.AreaPath";
const TITLE_FIELD = "System.Title";
const PARENT_FIELD = "System.Parent";
const RELATED = "System.LinkTypes.Related";
const DAY_MS = 86_400_000;
const WAIT = "Wait for the current move to finish.";
const STALE = "The dialog is out of date: open it again.";
const NOT_ON_BOARD = "That item is not on the board.";
const GONE_TARGET = "That iteration can no longer be picked.";

export type ReleaseMode = "move" | "split";

export interface ReleaseMoverDeps {
  gateway: Gateway;
  connection: () => Connection | undefined;
  /** The plan on screen. */
  plan: () => LoadedPlan | undefined;
  process: () => Promise<ProcessModel>;
  /** The planner writer: its busy flag, its change log, its reads and its patches. */
  writer: {
    readonly busy: boolean;
    /** Takes the busy flag; the answer gives it back. Undefined: already taken. */
    hold(): (() => void) | undefined;
    record(group: ChangeGroup, key?: string): Promise<void>;
    read(org: string, ids: readonly number[], shape: BatchShape): Promise<BatchItem[]>;
    patch(
      org: string,
      id: number,
      ops: readonly { op: string; path: string; value?: unknown }[],
    ): Promise<UpdateStateResult>;
  };
  /** The reads of the date lines (033); absent: a move writes no dates. */
  dates?: PlannerDatesDeps;
  /** Reads the plan again after the writes. */
  reload: () => Promise<void>;
  post: (message: PlannerHostMessage) => void;
  now?: () => number;
  today?: () => Day;
  newId?: () => string;
}

/** The dialog on screen. */
interface Session {
  connection: Connection;
  /** The release's key in the change log. */
  key: string;
  mode: ReleaseMode;
  rootId: number;
  targets: TargetRow[];
  /** The Feature and Epic types a part can be of. */
  partTypes: string[];
}

/** One fresh read of everything the dialog shows. */
interface Read {
  process: ProcessModel;
  family: ReleaseFamily;
  targets: TargetRow[];
  /** The family's items as Azure DevOps answered them, by id. */
  raw: Map<number, BatchItem>;
}

type MoveStep = Extract<ReleaseStep, { kind: "move" | "dates" }>;
type CreateStep = Extract<ReleaseStep, { kind: "create" }>;

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const text = (v: unknown): string => (typeof v === "string" ? v : "");
const itemUrlOf = (org: string, id: number): string =>
  `https://dev.azure.com/${encodeURIComponent(org)}/_apis/wit/workItems/${String(id)}`;
const releaseName = (r: Release): string =>
  r.kind === "node" ? pathName(r.path) : `${dayToIso(r.start)} to ${dayToIso(r.end)}`;
const childrenOf = (items: readonly BatchItem[]): number[] =>
  items.flatMap((w) => parseRelations(w.relations).children);
const partTypesOf = (family: ReleaseFamily): string[] => [
  ...new Set(
    family.items.filter((i) => i.level === "group" || i.level === "card").map((i) => i.type),
  ),
];

/** An identity is written by its sign-in name; every other value as it was read. */
const writable = (value: unknown): unknown =>
  typeof value === "object" && value !== null && "uniqueName" in value
    ? (value as { uniqueName: unknown }).uniqueName
    : value;

/**
 * The open requirements and bugs of the page's model and of the family that wait for something (FR-010), the
 * family's fresh read first. One on the whole release has no sprint days: it cannot be said to be late.
 */
function waitingItems(
  loaded: LoadedPlan,
  items: readonly FamilyItem[],
  raw: ReadonlyMap<number, BatchItem>,
): WaitingItem[] {
  const out = new Map<number, WaitingItem>();
  for (const i of loaded.model.items) {
    if (!i.open || (i.level !== "requirement" && i.level !== "bug")) continue;
    out.set(i.id, {
      id: i.id,
      title: i.title,
      ...(i.wholeRelease || i.from === undefined || i.to === undefined
        ? {}
        : { from: i.from, to: i.to, sprint: pathName(i.iterationPath) }),
      predecessorIds: i.predecessorIds,
    });
  }
  const release = loaded.release;
  for (const i of items) {
    if (i.level !== "requirement" && i.level !== "bug") continue;
    out.delete(i.id);
    if (i.work === "finished") continue;
    const whole = release?.kind === "node" && samePath(i.iteration, release.path);
    out.set(i.id, {
      id: i.id,
      title: i.title,
      ...(whole || i.from === undefined || i.to === undefined
        ? {}
        : { from: i.from, to: i.to, sprint: pathName(i.iteration) }),
      predecessorIds: parseRelations(raw.get(i.id)?.relations).predecessors,
    });
  }
  return [...out.values()].filter((w) => w.predecessorIds.length > 0);
}

/** The dates were read over the loaded plan: the family's fresh sprints, parents and children go over it. */
function freshDates(
  dates: ReleaseDates,
  release: Release,
  items: readonly FamilyItem[],
  raw: ReadonlyMap<number, BatchItem>,
): ReleaseDates {
  const byId = new Map(dates.items.map((i) => [i.id, i]));
  for (const i of items) {
    const known = byId.get(i.id);
    if (!known) continue;
    const next = { ...known };
    if (i.parentId !== undefined) next.parentId = i.parentId;
    if (i.level === "group" || i.level === "card") {
      next.childIds = parseRelations(raw.get(i.id)?.relations).children;
    } else if (release.kind === "node" && samePath(i.iteration, release.path)) {
      delete next.from;
      delete next.to;
    } else if (i.from !== undefined && i.to !== undefined) {
      next.from = i.from;
      next.to = i.to;
    }
    byId.set(i.id, next);
  }
  return { ...dates, items: [...byId.values()] };
}

export class ReleaseMover {
  private session: Session | undefined;
  /** Raised by each open, close and cancel: an older read is dropped, and a confirm writes nothing. */
  private generation = 0;
  private targetSeq = 0;
  private writing = false;
  private stop = false;
  private seq = 0;
  private readonly fields: QueryCache<TypeFieldInfo[]>;
  private readonly now: () => number;

  constructor(private readonly deps: ReleaseMoverDeps) {
    this.now = deps.now ?? Date.now;
    this.fields = new QueryCache("planner.copyFields", DAY_MS, this.now);
  }

  private refuse(message: string): void {
    this.deps.post({ type: "error", message });
  }

  /** Closes the dialog (a lock): a write under way goes on. */
  close(): void {
    this.generation++;
    if (!this.session) return;
    this.session = undefined;
    this.deps.post({ type: "releaseDialog", dialog: null });
  }

  /** The page's "Try again" after items of the family could not be read: the dialog is read again. */
  async retry(): Promise<void> {
    if (!this.session) return this.refuse(STALE);
    await this.open(this.session.rootId, this.session.mode);
  }

  /** The page's "Cancel": closes the dialog, or stops the write after the current item. */
  cancel(): void {
    if (this.writing) this.stop = true;
    else this.close();
  }

  /**
   * The dialog for the Feature or Epic `itemId`: the iteration tree and the family, read fresh. `target`: an
   * iteration picked at once (043/FR-008), when it can be picked.
   */
  async open(itemId: number, mode: ReleaseMode, target?: string): Promise<void> {
    if (this.deps.writer.busy) return this.refuse(WAIT);
    const c = this.deps.connection();
    const loaded = this.deps.plan();
    const release = loaded?.release;
    const item = loaded?.model.items.find((i) => i.id === itemId);
    const fits = item && (item.level === "card" || (mode === "move" && item.level === "group"));
    if (!c || !loaded || !release || !fits) return this.refuse(NOT_ON_BOARD);
    const generation = ++this.generation;
    try {
      const read = await withFeature(FEATURE, () => this.read(c, loaded, release, itemId));
      if (generation !== this.generation) return;
      this.session = {
        connection: c,
        key: releaseKeyOf(release),
        mode,
        rootId: itemId,
        targets: read.targets,
        partTypes: partTypesOf(read.family),
      };
      const picked =
        target === undefined
          ? undefined
          : read.targets.find((t) => t.pickable && samePath(t.path, target))?.path;
      this.postDialog(read, false, picked);
      if (picked !== undefined) await this.target(picked);
    } catch (e) {
      if (generation === this.generation) this.refuse(messageOf(e));
    }
  }

  private postDialog(read: Read, changed = false, target?: string): void {
    const session = this.session as Session;
    this.deps.post({
      type: "releaseDialog",
      dialog: {
        mode: session.mode,
        family: read.family,
        targets: read.targets,
        ...(changed ? { changed: true as const } : {}),
        ...(target === undefined ? {} : { target }),
      },
    });
  }

  /** A target was picked: one query for the items that can be a part there. */
  async target(path: string): Promise<void> {
    const session = this.session;
    if (!session) return this.refuse(STALE);
    const generation = this.generation;
    const asked = ++this.targetSeq;
    const late = () => generation !== this.generation || asked !== this.targetSeq;
    try {
      if (!session.targets.some((t) => t.pickable && samePath(t.path, path)))
        throw new Error(GONE_TARGET);
      const process = await this.deps.process();
      const candidates = await withFeature(FEATURE, () =>
        this.candidates(session.connection, process, path, session.partTypes),
      );
      if (!late()) this.deps.post({ type: "releaseParts", target: path, candidates });
    } catch (e) {
      if (!late()) this.deps.post({ type: "releaseParts", target: path, error: messageOf(e) });
    }
  }

  private async candidates(
    c: Connection,
    process: ProcessModel,
    path: string,
    types: readonly string[],
  ): Promise<PartCandidate[]> {
    const loaded = this.deps.plan();
    if (!loaded || types.length === 0) return [];
    const removed = removedStates(process);
    const conditions = [
      "[System.TeamProject] = @project",
      `[System.WorkItemType] IN (${types.map(quote).join(", ")})`,
      ...(removed.length > 0 ? [`[System.State] NOT IN (${removed.map(quote).join(", ")})`] : []),
      `[${ITERATION_FIELD}] UNDER ${quote(path)}`,
    ];
    const { ids } = await queryIds(
      this.deps.gateway,
      c.org,
      c.project,
      `SELECT [System.Id] FROM WorkItems WHERE ${conditions.join(" AND ")} ORDER BY [System.Id]`,
    );
    const teamField = loaded.owners[0]?.field ?? AREA_FIELD;
    const items = await this.deps.writer.read(c.org, ids, {
      fields: [TITLE_FIELD, "System.WorkItemType", "System.State", teamField],
    });
    const teams = loaded.owners.map((o): PlannerTeam => ({ ...o, sprints: [] }));
    return readCandidates(items, { process, teams });
  }

  /** The iteration tree and the family, level by level; what was asked and did not come back is `unreadable`. */
  private async read(
    c: Connection,
    loaded: LoadedPlan,
    release: Release,
    rootId: number,
  ): Promise<Read> {
    const { gateway, writer } = this.deps;
    const process = await this.deps.process();
    const node = await iterationTree(gateway, c.org, c.project);
    const tree: IterationNode[] = [toIterationTree(node as Parameters<typeof toIterationTree>[0])];
    const targets = releaseTargets({
      tree,
      release,
      sprints: loaded.sprints,
      today: this.deps.today?.() ?? dayOfDate(new Date()),
    });

    const teamField = loaded.owners[0]?.field ?? AREA_FIELD;
    const raw = new Map<number, BatchItem>();
    const unreadable: number[] = [];
    const read = async (ids: readonly number[], shape: BatchShape): Promise<BatchItem[]> => {
      const items = await writer.read(c.org, ids, shape);
      for (const item of items) raw.set(item.id, item);
      unreadable.push(...ids.filter((id) => !raw.has(id)));
      return items;
    };
    const relations: BatchShape = { expand: "relations" };
    const levelOf = (w: BatchItem) =>
      plannerLevelOfType(loaded.levels, text(w.fields["System.WorkItemType"]));

    const [root] = await read([rootId], relations);
    if (!root) throw new Error(`#${String(rootId)} could not be read.`);
    const isGroup = levelOf(root) === "group";
    const cards = isGroup
      ? (await read(childrenOf([root]), relations)).filter((w) => levelOf(w) === "card")
      : [root];
    const work = (await read(childrenOf(cards), relations)).filter((w) => {
      const type = text(w.fields["System.WorkItemType"]);
      return levelOf(w) === "requirement" || includesName(process.bugTypes, type);
    });
    await read(childrenOf(work), {
      fields: [
        TITLE_FIELD,
        "System.WorkItemType",
        "System.State",
        ITERATION_FIELD,
        PARENT_FIELD,
        teamField,
      ],
    });
    // A Feature's Epic: its part, and a parent for the copies.
    const parent = parseRelations(root.relations).parent;
    if (!isGroup && parent !== undefined) await read([parent], relations);

    const teams = loaded.owners.map((o): PlannerTeam => ({
      ...o,
      sprints: loaded.sprints.filter((s) => s.team === o.name),
    }));
    const items = readFamily([...raw.values()], {
      process,
      levels: loaded.levels,
      teams,
      release,
      tree,
      inRelease: inReleaseShown(release, loaded.sprints),
    });
    const dates = this.deps.dates
      ? await readReleaseDates(this.deps.dates, c, loaded, process, items)
      : undefined;
    const names = levelNames(loaded.levels);
    const family: ReleaseFamily = {
      rootId,
      releaseName: releaseName(release),
      levelNames: {
        ...names,
        ...(loaded.levels.task ? { task: loaded.levels.task.name } : {}),
      },
      items,
      ...(unreadable.length > 0 ? { unreadable } : {}),
      waiting: waitingItems(loaded, items, raw),
      ...(dates ? { dates: freshDates(dates, release, items, raw) } : {}),
    };
    return { process, family, targets, raw };
  }

  /**
   * "Move" or "Split": everything is read and planned again. A plan other than the one the dialog showed
   * (`signature`) goes back to it with `changed` and nothing is written.
   */
  async confirm(choices: ReleaseChoices, signature: string): Promise<void> {
    if (this.deps.writer.busy) return this.refuse(WAIT);
    const session = this.session;
    const c = this.deps.connection();
    const loaded = this.deps.plan();
    const release = loaded?.release;
    if (
      !session ||
      !c ||
      !loaded ||
      !release ||
      c.org !== session.connection.org ||
      c.project !== session.connection.project ||
      releaseKeyOf(release) !== session.key ||
      (session.mode === "split" && choices.ticked === undefined)
    ) {
      this.close();
      return this.refuse(STALE);
    }
    const done = this.deps.writer.hold();
    if (!done) return this.refuse(WAIT);
    const generation = this.generation;
    try {
      await withFeature(FEATURE, async () => {
        const read = await this.read(c, loaded, release, session.rootId);
        const row = read.targets.find((t) => t.pickable && samePath(t.path, choices.target));
        const candidates = row
          ? await this.candidates(c, read.process, row.path, partTypesOf(read.family))
          : [];
        if (generation !== this.generation) return;
        const { ticked, ...rest } = choices;
        const plan = planRelease(
          read.family,
          row ? { ...row, candidates } : undefined,
          session.mode === "split" ? { ...rest, ticked: ticked ?? [] } : rest,
        );
        if (plan.blocked || plan.signature !== signature) {
          session.targets = read.targets;
          session.partTypes = partTypesOf(read.family);
          this.postDialog(read, true);
          this.deps.post(
            row
              ? { type: "releaseParts", target: row.path, candidates }
              : { type: "releaseParts", target: choices.target, error: GONE_TARGET },
          );
          return;
        }
        // The fields of the copies first: a failure here writes nothing.
        const creates = plan.steps.filter((s): s is CreateStep => s.kind === "create");
        const required = await this.requiredFields(c, [...new Set(creates.map((s) => s.type))]);
        if (generation !== this.generation) return;
        this.close();
        await this.write(session, loaded, read, plan.groupTitle, plan.steps, {
          target: (row as TargetRow).path,
          required,
        });
      });
    } catch (e) {
      this.refuse(messageOf(e));
    } finally {
      done();
    }
  }

  /** Per type, the fields it always requires, without the `System.*` ones, which are set apart (kept 24 h). */
  private async requiredFields(
    c: Connection,
    types: readonly string[],
  ): Promise<Map<string, string[]>> {
    const out = new Map<string, string[]>();
    for (const type of types) {
      const list = await this.fields.get(c.org, `${c.project}/${type}`.toLowerCase(), () =>
        typeFields(this.deps.gateway, c.org, c.project, type),
      );
      out.set(
        type,
        list
          .filter((f) => f.alwaysRequired && !f.referenceName.startsWith("System."))
          .map((f) => f.referenceName),
      );
    }
    return out;
  }

  private async write(
    session: Session,
    loaded: LoadedPlan,
    read: Read,
    title: string,
    steps: readonly ReleaseStep[],
    copies: { target: string; required: ReadonlyMap<string, readonly string[]> },
  ): Promise<void> {
    const c = session.connection;
    const now = this.now();
    const id = this.deps.newId?.() ?? `release-${String(now)}-${String(++this.seq)}`;
    let group = newGroup(id, now, title);
    /** The ids of the copies created, by the reference the plan named them with. */
    const refs = new Map<string, number>();
    const pending = new Set(steps.flatMap((s) => (s.kind === "create" ? [] : [s.id])));
    let written = 0;
    let failure: string | undefined;
    const progress = (): void => {
      this.deps.post({ type: "pending", ids: [...pending] });
      this.deps.post({
        type: "writeProgress",
        group: id,
        done: written,
        total: steps.length,
        what: session.mode,
      });
    };
    this.writing = true;
    this.stop = false;
    try {
      progress();
      for (const step of steps) {
        if (this.stop) {
          failure = `Cancelled: ${String(written)} of ${String(steps.length)} written.`;
          break;
        }
        try {
          const lines =
            step.kind === "create"
              ? [await this.create(c, loaded, read, step, refs, copies)]
              : await this.update(c, read, step, refs);
          for (const line of lines) group = withLine(group, line);
          written++;
          await this.deps.writer.record(group, session.key);
          if (step.kind !== "create") pending.delete(step.id);
          progress();
        } catch (e) {
          const what =
            step.kind === "create"
              ? `Creating ${step.type} "${step.title}"`
              : `Updating #${String(step.id)}`;
          const kept = written > 0 ? " (see Changes: Undo puts them back)" : "";
          failure = `${what} failed: ${messageOf(e)}. ${String(written)} of ${String(
            steps.length,
          )} written${kept}.`;
          break;
        }
      }
    } finally {
      this.writing = false;
    }
    if (failure) {
      if (group.lines.length > 0)
        await this.deps.writer.record(failGroup(group, failure), session.key);
      this.refuse(failure);
    }
    this.deps.post({ type: "pending", ids: [] });
    await this.deps.reload();
  }

  /** The copy of an Epic or a Feature (FR-009), with its links, in one write. */
  private async create(
    c: Connection,
    loaded: LoadedPlan,
    read: Read,
    step: CreateStep,
    refs: Map<string, number>,
    copies: { target: string; required: ReadonlyMap<string, readonly string[]> },
  ): Promise<ChangeLine> {
    const original = read.raw.get(step.from);
    if (!original) throw new Error(`#${String(step.from)} could not be read`);
    const teamField = loaded.owners[0]?.field ?? AREA_FIELD;
    const given = (name: string): unknown => {
      const value = original.fields[name];
      return value === "" ? undefined : writable(value);
    };
    const fields: Record<string, unknown> = {
      ...Object.fromEntries(
        (copies.required.get(step.type) ?? []).map((name) => [name, given(name)]),
      ),
      [TITLE_FIELD]: step.title,
      [ITERATION_FIELD]: copies.target,
      [AREA_FIELD]: given(AREA_FIELD),
      ...(teamField === AREA_FIELD ? {} : { [teamField]: given(teamField) }),
      "System.Tags": given("System.Tags"),
      "System.Description": `<p>Split from #${String(step.from)}</p>`,
    };
    const parent = step.parent === undefined ? undefined : resolve(step.parent, refs);
    const result = await createItem(this.deps.gateway, c.org, c.project, step.type, fields, [
      ...(parent === undefined ? [] : [{ rel: HIERARCHY_REVERSE, url: itemUrlOf(c.org, parent) }]),
      { rel: RELATED, url: itemUrlOf(c.org, step.from) },
    ]);
    if (!result.ok) throw new Error(refusalOf(result.error));
    refs.set(step.ref, result.id);
    return {
      id: result.id,
      field: "Created",
      old: "",
      new: step.title,
      rev: result.rev,
      created: { type: step.type, from: step.from },
    };
  }

  /** The iteration, the parent and the dates of one item, in one patch with `test /rev` (API-WI-25). */
  private async update(
    c: Connection,
    read: Read,
    step: MoveStep,
    refs: ReadonlyMap<string, number>,
  ): Promise<ChangeLine[]> {
    const item = read.raw.get(step.id);
    if (!item) throw new Error(`#${String(step.id)} could not be read`);
    const ops: JsonPatchOp[] = [{ op: "test", path: "/rev", value: item.rev }];
    const lines: Omit<ChangeLine, "rev">[] = [];
    if (step.kind === "move") {
      ops.push({ op: "add", path: `/fields/${ITERATION_FIELD}`, value: step.to });
      lines.push({
        id: step.id,
        field: ITERATION_FIELD,
        old: text(item.fields[ITERATION_FIELD]),
        new: step.to,
      });
    }
    if (step.kind === "move" && step.parent !== undefined) {
      const parent = resolve(step.parent, refs);
      const [fresh] = await this.deps.writer.read(c.org, [step.id], { expand: "relations" });
      if (!fresh) throw new Error(`#${String(step.id)} could not be read`);
      if (fresh.rev !== item.rev) throw new Error(refusalOf({ kind: "conflict" }));
      const relations = fresh.relations ?? [];
      const index = relations.findIndex((r) => r.rel === HIERARCHY_REVERSE);
      const current = parseRelations(relations).parent;
      if (current !== parent) {
        if (index >= 0) ops.push({ op: "remove", path: `/relations/${String(index)}` });
        ops.push({
          op: "add",
          path: "/relations/-",
          value: { rel: HIERARCHY_REVERSE, url: itemUrlOf(c.org, parent) },
        });
        lines.push({
          id: step.id,
          field: PARENT_FIELD,
          old: current === undefined ? "" : String(current),
          new: String(parent),
          relation: {
            rel: HIERARCHY_REVERSE,
            ...(current === undefined ? {} : { oldParent: current }),
            newParent: parent,
          },
        });
      }
    }
    const dates = read.family.dates;
    if (step.dates && dates) {
      const stored = dates.items.find((i) => i.id === step.id);
      for (const [field, key, old] of [
        [dates.start, "start", text(stored?.start)],
        [dates.target, "target", text(stored?.target)],
      ] as const) {
        const value = step.dates === "clear" ? undefined : step.dates[key];
        // Nothing to clear in an empty field.
        if (value === undefined && (step.dates !== "clear" || !old)) continue;
        ops.push(
          value === undefined
            ? { op: "remove", path: `/fields/${field}` }
            : { op: "add", path: `/fields/${field}`, value },
        );
        lines.push({ id: step.id, field, old, new: value ?? "" });
      }
    }
    const result = await this.deps.writer.patch(c.org, step.id, ops);
    if (!result.ok) throw new Error(refusalOf(result.error));
    return lines.map((line) => ({ ...line, rev: result.item.rev }));
  }
}

function resolve(parent: number | string, refs: ReadonlyMap<string, number>): number {
  const id = typeof parent === "number" ? parent : refs.get(parent);
  if (id === undefined) throw new Error("its parent was not created");
  return id;
}

const refusalOf = (error: { kind: string; message?: string }): string =>
  error.kind === "conflict" ? "it was changed by someone else meanwhile" : (error.message ?? "");
