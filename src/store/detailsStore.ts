import { mapLimit } from "../azdo/concurrency";
import type { BatchItem, BatchShape } from "../azdo/batch";
import { diskKey, type DiskCache } from "../azdo/diskCache";
import type { ProjectField } from "../azdo/endpoints/wit";
import type { CardSettings } from "../azdo/endpoints/work";
import { withFeature } from "../azdo/feature";
import { Emitter } from "../core/emitter";
import type { DetailsInputs, DetailsSettings, FieldMeta, LinkedItem } from "../core/details/inputs";
import { parseRelations } from "../core/links/parseRelations";
import { parentOf, str } from "../core/myWork/fields";
import type { WorkItem, WorkItemCard } from "../core/myWork/model";
import type { ProcessModel, TeamBacklogModel } from "../core/process/model";
import { known, UNKNOWN } from "../core/sidebar/inputs";
import type { Sprint } from "../core/sprints/model";
import { TtlCache } from "./cache";
import type { Connection } from "./connectionStore";
import type { ProjectRef } from "./processStore";

// The details panel's data (012, research R5): per item id, what `DetailsInputs` needs. It takes
// the item and its linked items from the sidebar's list first (0 requests), reads the ids it
// lacks in ONE batch (two when the item itself is missing: the linked ids come with its
// relations), and keeps card settings and field metadata for an hour. Organization images come
// after the first draw (`loadImages`), kept on disk by URL. Hidden panels cost nothing: the host
// calls `refresh` with the visible ids only.
//
// Request cost of `open`, counting the item batches: a listed item with its linked items in the
// sidebar 0; a listed item 1 (SC-001); another item at most 2, plus one process model for
// another project. Card settings and field metadata are not item reads: one request each per
// project (and team level), then cached for an hour.

const FEATURE = "details";
const HOUR_MS = 60 * 60 * 1000;
/** A copy this store read is used again without reading for this long (a re-open, a fast click). */
const OWN_FRESH_MS = 60 * 1000;
const IMAGES_IN_FLIGHT = 4;
const EXPAND: BatchShape = { expand: "relations" };

export interface DetailsDeps {
  /** The ready connection; undefined: signed out (or not connected), the panels say so. */
  connection: () => Connection | undefined;
  read: (org: string, ids: readonly number[], shape: BatchShape) => Promise<BatchItem[]>;
  /** What the sidebar's list holds (`MyWorkStore.heldItem`). */
  held: (id: number) => { item: WorkItem; expanded: boolean } | undefined;
  /** The listed card of an item (004), when it is listed. */
  card: (id: number) => WorkItemCard | undefined;
  sprints: () => Sprint[];
  settings: () => DetailsSettings;
  processes: { processModel: (p: ProjectRef) => Promise<ProcessModel> };
  /** The ref of any project of the organization (the connection's own, or one read once). */
  projectRef: (org: string, project: string) => Promise<ProjectRef>;
  /** The followed team of the project (003) and its backlog model (002); none: tags only. */
  followedTeam: (
    connection: Connection,
    project: string,
  ) => Promise<{ team: string; backlog?: TeamBacklogModel } | undefined>;
  cardSettings: (
    org: string,
    project: string,
    team: string,
    boardId: string,
  ) => Promise<CardSettings>;
  projectFields: (org: string, project: string) => Promise<ProjectField[]>;
  /** `imageAsDataUri` of the gateway: undefined = refused (the image becomes a link). */
  image: (org: string, url: string) => Promise<string | undefined>;
  disk?: Pick<DiskCache, "readThrough">;
  now?: () => number;
}

export interface DetailsUpdate {
  id: number;
  inputs: DetailsInputs;
}

interface Own {
  item: WorkItem;
  at: number;
}

const toItem = (b: BatchItem): WorkItem => ({
  id: b.id,
  rev: b.rev,
  fields: b.fields,
  ...(b.relations ? { relations: b.relations } : {}),
});

/** The ids an item links to that the panel shows (parent, children, 005 links), in id order. */
export function linkedIds(item: WorkItem): number[] {
  const l = parseRelations(item.relations);
  const ids = new Set<number>([
    ...(parentOf(item) !== undefined ? [parentOf(item)!] : []),
    ...(l.parent !== undefined ? [l.parent] : []),
    ...l.children,
    ...l.predecessors,
    ...l.successors,
    ...l.duplicates,
    ...(l.duplicateOf !== undefined ? [l.duplicateOf] : []),
  ]);
  ids.delete(item.id);
  return [...ids].sort((a, b) => a - b);
}

function toLinked(w: WorkItem): LinkedItem {
  const a = w.fields["System.AssignedTo"];
  const o = typeof a === "object" && a !== null ? (a as Record<string, unknown>) : undefined;
  const parent = parentOf(w);
  const iteration = str(w, "System.IterationPath");
  return {
    id: w.id,
    ...(w.rev !== undefined ? { rev: w.rev } : {}),
    type: str(w, "System.WorkItemType"),
    state: str(w, "System.State"),
    title: str(w, "System.Title"),
    ...(o && typeof o["displayName"] === "string"
      ? {
          assignee: {
            ...(typeof o["id"] === "string" ? { id: o["id"] } : {}),
            displayName: o["displayName"],
          },
        }
      : {}),
    ...(iteration ? { iterationPath: iteration } : {}),
    ...(parent !== undefined ? { parent } : {}),
  };
}

export class DetailsStore {
  private readonly own = new Map<number, Own>();
  /** Ids asked for and not returned: the item cannot be read (deleted, no access). */
  private readonly unreadable = new Set<number>();
  private readonly images = new Map<number, Record<string, string>>();
  private readonly known = new Map<number, DetailsInputs>();
  private readonly changed = new Emitter<DetailsUpdate>();
  readonly onDidChange = this.changed.event;
  private readonly cardCache: TtlCache<CardSettings>;
  private readonly fieldCache: TtlCache<FieldMeta[]>;
  private readonly now: () => number;

  constructor(private readonly deps: DetailsDeps) {
    this.now = deps.now ?? Date.now;
    this.cardCache = new TtlCache(HOUR_MS, this.now);
    this.fieldCache = new TtlCache(HOUR_MS, this.now);
  }

  /** The last inputs of an id, if it was opened. */
  inputs(id: number): DetailsInputs | undefined {
    return this.known.get(id);
  }

  /** Forgets what is kept for an id (a closed panel). */
  forget(id: number): void {
    this.own.delete(id);
    this.unreadable.delete(id);
    this.images.delete(id);
    this.known.delete(id);
  }

  /** Reload and Refresh: the cached card settings and field metadata are read again. */
  clear(): void {
    this.own.clear();
    this.unreadable.clear();
    this.cardCache.clear();
    this.fieldCache.clear();
  }

  /** Gathers the inputs of an item, from the sidebar first, and emits them. Never throws. */
  open(id: number): Promise<DetailsInputs> {
    return withFeature(FEATURE, async () => {
      const connection = this.deps.connection();
      if (!connection) return this.emit(id, this.signedOut());
      this.unreadable.delete(id);
      try {
        await this.load([id], connection, {});
      } catch {
        this.unreadable.add(id); // offline or refused: the panel says it cannot read the item
      }
      return this.emit(id, await this.compose(id, connection));
    });
  }

  /**
   * The sidebar's cycle ended (006 FR-006), or Reload: reads, in one batch, the visible items and
   * their linked items that the sidebar does not hold, then emits each visible id. Nothing when no
   * panel is visible (FR-016). An item the batch does not return is unreadable from now on.
   */
  refresh(visibleIds: readonly number[]): Promise<void> {
    const ids = [...new Set(visibleIds)];
    if (ids.length === 0) return Promise.resolve();
    return withFeature(FEATURE, async () => {
      const connection = this.deps.connection();
      if (!connection) {
        for (const id of ids) this.emit(id, this.signedOut());
        return;
      }
      try {
        await this.load(ids, connection, { force: true });
      } catch {
        return; // a failed refresh keeps what is on screen (006 story 2)
      }
      for (const id of ids) this.emit(id, await this.compose(id, connection));
    });
  }

  /**
   * Downloads the organization images of an item (after its first draw) and emits again with
   * `images`. `urls` are the sources `imageSources` found in the sanitized fields; another host's
   * sends no request (the gateway call refuses it), a refused or failed one is left out and the
   * page shows a link. Each image costs 1 request, once: the data URI is kept on disk by URL.
   */
  loadImages(id: number, urls: readonly string[]): Promise<void> {
    return withFeature(FEATURE, async () => {
      const connection = this.deps.connection();
      const mine = this.images.get(id) ?? {};
      const wanted = [...new Set(urls)].filter((u) => !(u in mine));
      if (!connection || wanted.length === 0) return;
      const { org, project } = connection;
      const got = await mapLimit(wanted, IMAGES_IN_FLIGHT, (url) =>
        this.imageOf(org, project, url),
      );
      const next = { ...mine };
      got.forEach((r, i) => {
        if (r.status === "fulfilled" && r.value !== undefined) next[wanted[i]!] = r.value;
      });
      this.images.set(id, next);
      const last = this.known.get(id);
      if (last) this.emit(id, { ...last, images: next });
    });
  }

  private imageOf(org: string, project: string, url: string): Promise<string | undefined> {
    const read = () => this.deps.image(org, url);
    const disk = this.deps.disk;
    if (!disk) return read();
    return disk.readThrough<string | undefined>({
      key: diskKey(org, project, "image", url),
      accept: () => true,
      read,
      keep: (v) => (v === undefined ? undefined : {}),
    });
  }

  private signedOut(): DetailsInputs {
    return {
      signedOut: true,
      linked: [],
      sprints: [],
      fieldMeta: [],
      settings: this.deps.settings(),
    };
  }

  private emit(id: number, inputs: DetailsInputs): DetailsInputs {
    this.known.set(id, inputs);
    this.changed.fire({ id, inputs });
    return inputs;
  }

  /** The best copy of an item: the sidebar's, when it holds it with relations, else our own. */
  private copy(id: number, needRelations: boolean): WorkItem | undefined {
    const held = this.deps.held(id);
    const own = this.own.get(id);
    if (held && (held.expanded || !needRelations)) {
      if (!own || (held.item.rev ?? 0) >= (own.item.rev ?? 0)) return held.item;
    }
    return own?.item;
  }

  private fresh(id: number, needRelations: boolean): boolean {
    if (this.deps.held(id)?.expanded || (!needRelations && this.deps.held(id))) return true;
    const own = this.own.get(id);
    return own !== undefined && this.now() - own.at < OWN_FRESH_MS;
  }

  /**
   * Makes sure `ids` (read with relations) and their linked items are in the sidebar or in our
   * copies. `force`: read what the sidebar does not hold even when our copy is recent, which is
   * what a cycle wants.
   */
  private async load(
    ids: readonly number[],
    connection: Connection,
    o: { force?: boolean },
  ): Promise<void> {
    const need = (id: number, relations: boolean) =>
      this.deps.held(id)?.expanded || (!relations && this.deps.held(id))
        ? false
        : o.force
          ? true
          : !this.fresh(id, relations);
    const items = ids.filter((id) => need(id, true));
    const linkedOfKnown = ids.flatMap((id) => {
      const w = this.copy(id, true);
      return w ? linkedIds(w) : [];
    });
    const linked = [...new Set(linkedOfKnown)].filter((id) => !ids.includes(id) && need(id, false));
    const first = [...items, ...linked];
    const got = await this.read(connection.org, first);
    for (const id of items) if (!got.has(id)) this.dropped(id);
    // The item was missing: its linked ids are known only now.
    const more = [
      ...new Set(
        items.flatMap((id) => {
          const w = got.get(id);
          return w ? linkedIds(w) : [];
        }),
      ),
    ].filter((id) => !ids.includes(id) && !first.includes(id) && need(id, false));
    if (more.length > 0) await this.read(connection.org, more);
  }

  private dropped(id: number): void {
    this.own.delete(id);
    this.unreadable.add(id);
  }

  private async read(org: string, ids: readonly number[]): Promise<Map<number, WorkItem>> {
    const out = new Map<number, WorkItem>();
    if (ids.length === 0) return out;
    for (const b of await this.deps.read(org, ids, EXPAND)) {
      const w = toItem(b);
      out.set(b.id, w);
      this.unreadable.delete(b.id);
      this.own.set(b.id, { item: w, at: this.now() });
    }
    return out;
  }

  private async compose(id: number, connection: Connection): Promise<DetailsInputs> {
    const base = {
      linked: [] as LinkedItem[],
      sprints: this.deps.sprints(),
      fieldMeta: [] as FieldMeta[],
      settings: this.deps.settings(),
    };
    const w = this.unreadable.has(id) ? undefined : this.copy(id, true);
    if (!w) return base;
    const project = str(w, "System.TeamProject") || connection.project;
    const type = str(w, "System.WorkItemType");
    const item = { ...w, project, type, state: str(w, "System.State") };
    const card = this.deps.card(id);
    const images = this.images.get(id);
    const [process, followed, fieldMeta] = await Promise.all([
      this.process(connection, project),
      this.deps.followedTeam(connection, project).catch(() => undefined),
      this.fields(connection.org, project),
    ]);
    const cardSettings = await this.cardSettingsOf(connection.org, project, type, followed);
    const linked = linkedIds(w).flatMap((l) => {
      const c = this.copy(l, false);
      return c ? [toLinked(c)] : [];
    });
    return {
      ...base,
      item,
      linked,
      fieldMeta,
      ...(process ? { process } : {}),
      ...(followed?.backlog ? { team: followed.backlog } : {}),
      ...(card ? { card } : {}),
      ...(cardSettings ? { cardSettings } : {}),
      ...(images ? { images } : {}),
    };
  }

  private async process(c: Connection, project: string): Promise<ProcessModel | undefined> {
    try {
      return await this.deps.processes.processModel(await this.deps.projectRef(c.org, project));
    } catch {
      return undefined;
    }
  }

  private async fields(org: string, project: string): Promise<FieldMeta[]> {
    try {
      return await this.fieldCache.get(`${org}/${project}`.toLowerCase(), async () =>
        (await this.deps.projectFields(org, project)).map((f) => ({
          referenceName: f.referenceName,
          name: f.name,
          type: f.type,
        })),
      );
    } catch {
      return [];
    }
  }

  /** Card fields of the item's type on the followed team's board level; none: tags only. */
  private async cardSettingsOf(
    org: string,
    project: string,
    type: string,
    followed: { team: string; backlog?: TeamBacklogModel } | undefined,
  ): Promise<DetailsInputs["cardSettings"]> {
    const level = followed?.backlog?.levels.find((l) =>
      l.types.some((t) => t.toLowerCase() === type.toLowerCase()),
    );
    if (!followed || !level) return undefined;
    try {
      const all = await this.cardCache.get(
        `${org}/${project}/${followed.team}/${level.id}`.toLowerCase(),
        () => this.deps.cardSettings(org, project, followed.team, level.id),
      );
      const key = Object.keys(all).find((t) => t.toLowerCase() === type.toLowerCase());
      return key === undefined ? undefined : known(all[key]!, new Date(this.now()).toISOString());
    } catch {
      return UNKNOWN;
    }
  }
}
