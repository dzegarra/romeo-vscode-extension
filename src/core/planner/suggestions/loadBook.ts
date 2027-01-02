// The load book of the Suggestions (043): one cell per person, team and sprint and per activity pool, team and
// sprint, with the numbers the Capacity planner's meters show, ready to be asked "what if". Pure.
import type { CapacityData } from "../../../webview/plannerProtocol";
import type { Day } from "../dates";
import type { Availability } from "../people/availability";
import { activitiesOf, type CandidatePerson } from "../people/candidates";
import { meterOf, type LoadItem, type Meter } from "../people/load";
import { personMeter } from "../people/personMeter";
import { poolFreeRoom } from "../people/pools";
import type { TeamSprint } from "../release";

export type LoadData = Pick<
  CapacityData,
  | "mode"
  | "availability"
  | "loads"
  | "velocity"
  | "conversion"
  | "activities"
  | "itemActivities"
  | "activityCapacity"
>;

export interface LoadCell {
  kind: "person" | "pool";
  /** The person's key, or the pool's activity. */
  who: string;
  team: string;
  /** The sprint's iteration path. */
  sprint: string;
  load: number;
  capacity: number;
  over: boolean;
}

/** One item that changes sprint and/or person; what is left out stays. */
export interface LoadChange {
  id: number;
  sprint?: string;
  person?: string;
}

export interface LoadResult {
  /** Cells over capacity from the current sprint on, before and after. */
  overBefore: number;
  overAfter: number;
  /** The first cell that is over after and by more than before (it got load, or its pool lost room). */
  worse?: LoadCell;
}

/** A team sprint of the book: who is in it, and their capacity in estimate units (none: unknown). */
interface TeamSprintData {
  team: string;
  sprint: string;
  availability: Availability[];
  capacity: Map<string, number | undefined>;
  velocity?: number;
  /** The pools' room can be worked out: people on record, and their hours convert to estimate units. */
  pools: boolean;
}

const EPS = 1e-9;
const keyOf = (team: string, sprint: string): string => `${team}|${sprint.toLowerCase()}`;
const cellKey = (c: Pick<LoadCell, "kind" | "who">): string => `${c.kind}|${c.who}`;

export class LoadBook {
  private readonly sprints = new Map<string, TeamSprintData>();
  private readonly loads = new Map<string, LoadItem[]>();
  private readonly itemAt = new Map<number, { team: string; key: string; item: LoadItem }>();
  private readonly cells = new Map<string, Map<string, LoadCell>>();
  private readonly overTotal: number;

  private constructor(
    private readonly data: LoadData,
    sprints: readonly TeamSprint[],
  ) {
    for (const load of data.loads) {
      const key = keyOf(load.team, load.sprint);
      const list = this.loads.get(key);
      if (list) list.push(load.item);
      else this.loads.set(key, [load.item]);
      this.itemAt.set(load.item.id, { team: load.team, key, item: load.item });
    }
    let over = 0;
    for (const s of sprints) {
      const key = keyOf(s.team, s.path);
      if (this.sprints.has(key)) continue;
      const read = this.readSprint(s);
      this.sprints.set(key, read);
      const cells = this.cellsOf(read, this.loads.get(key) ?? []);
      this.cells.set(key, cells);
      for (const cell of cells.values()) if (cell.over) over++;
    }
    this.overTotal = over;
  }

  /**
   * The book of the team sprints that have not ended; undefined unless capacity is counted in estimates and was
   * read (FR-003).
   */
  static of(
    data: LoadData | undefined,
    sprints: readonly TeamSprint[],
    today: Day,
  ): LoadBook | undefined {
    if (data?.mode !== "pbiEstimates") return undefined;
    return new LoadBook(
      data,
      sprints.filter((s) => !s.projected && s.end >= today),
    );
  }

  private readSprint(s: TeamSprint): TeamSprintData {
    const availability = this.data.availability.filter(
      (a) => a.team === s.team && a.sprint.toLowerCase() === s.path.toLowerCase(),
    );
    const meterData = {
      availability,
      loads: [],
      velocity: this.data.velocity,
      ...(this.data.conversion ? { conversion: this.data.conversion } : {}),
    };
    const capacity = new Map(
      availability.map((a) => [
        a.person,
        personMeter(meterData, "pbiEstimates", [a.person], s.team, {
          path: s.path,
          start: s.start,
          end: s.end,
        }).capacity?.value,
      ]),
    );
    const velocity = this.data.velocity.find((v) => v.team === s.team)?.value;
    return {
      team: s.team,
      sprint: s.path,
      availability,
      capacity,
      ...(velocity === undefined ? {} : { velocity }),
      pools: [...capacity.values()].some((c) => c !== undefined),
    };
  }

  private cellsOf(at: TeamSprintData, items: readonly LoadItem[]): Map<string, LoadCell> {
    const out = new Map<string, LoadCell>();
    const add = (cell: Omit<LoadCell, "team" | "sprint">): void => {
      out.set(cellKey(cell), { ...cell, team: at.team, sprint: at.sprint });
    };
    const meterOfPerson = (person: string) =>
      meterOf(
        items.filter((i) => i.assignee === person),
        at.capacity.get(person),
        "",
      );
    for (const [person, capacity] of at.capacity) {
      if (capacity === undefined) continue;
      const m = meterOfPerson(person);
      add({
        kind: "person",
        who: person,
        load: m.done + m.inProgress + m.notStarted,
        capacity: m.capacity ?? 0,
        over: m.over,
      });
    }
    if (!at.pools) return out;
    const { conversion, itemActivities, activityCapacity } = this.data;
    for (const activity of this.data.activities) {
      const own = items.filter((i) => itemActivities?.[String(i.id)] === activity);
      const room = poolFreeRoom({
        availability: at.availability,
        activity,
        perActivity: activityCapacity === "perActivity",
        ...(conversion ? { conversion } : {}),
        ...(at.velocity === undefined ? {} : { velocity: at.velocity }),
        meterOfPerson,
        items: () => own,
      });
      const m = meterOf(
        own.filter((i) => !i.assignee),
        room,
        "",
      );
      add({
        kind: "pool",
        who: activity,
        load: m.done + m.inProgress + m.notStarted,
        capacity: m.capacity ?? 0,
        over: m.over,
      });
    }
    return out;
  }

  /** The cell of a person or a pool in a team sprint; none: no known capacity there. */
  cell(kind: LoadCell["kind"], who: string, team: string, sprint: string): LoadCell | undefined {
    return this.cells.get(keyOf(team, sprint))?.get(cellKey({ kind, who }));
  }

  /** The cells that are over, as their meters show it (035/FR-004). */
  overCells(): LoadCell[] {
    return [...this.cells.values()].flatMap((m) => [...m.values()].filter((c) => c.over));
  }

  /** The work of a cell: a person's items, or the unassigned ones of a pool's activity. */
  itemsOf(cell: Pick<LoadCell, "kind" | "who" | "team" | "sprint">): LoadItem[] {
    const items = this.loads.get(keyOf(cell.team, cell.sprint)) ?? [];
    return items.filter((i) =>
      cell.kind === "person"
        ? i.assignee === cell.who
        : !i.assignee && this.data.itemActivities?.[String(i.id)] === cell.who,
    );
  }

  /** The people with a known capacity in a team sprint, as the ranking of 035/FR-019 reads them. */
  peopleOf(team: string, sprint: string): CandidatePerson[] {
    const at = this.sprints.get(keyOf(team, sprint));
    if (!at) return [];
    return [...at.capacity].flatMap(([person, capacity]) => {
      if (capacity === undefined) return [];
      const availability = at.availability.find((a) => a.person === person);
      return [
        {
          person,
          team,
          activities: availability ? activitiesOf(availability) : [],
          capacity,
          items: this.itemsOf({ kind: "person", who: person, team, sprint }),
        },
      ];
    });
  }

  /** A person's meter in a team sprint once the changes are made; none: no known capacity there. */
  meterAfter(
    person: string,
    team: string,
    sprint: string,
    changes: readonly LoadChange[] = [],
  ): Meter | undefined {
    const key = keyOf(team, sprint);
    const capacity = this.sprints.get(key)?.capacity.get(person);
    if (capacity === undefined) return undefined;
    const items = this.changed(changes).get(key) ?? this.loads.get(key) ?? [];
    return meterOf(
      items.filter((i) => i.assignee === person),
      capacity,
      "",
    );
  }

  /** The item as capacity counts it (its estimate is `amount`). */
  itemOf(id: number): LoadItem | undefined {
    return this.itemAt.get(id)?.item;
  }

  /**
   * The cells over capacity before and after the changes. Every cell of the touched sprints is worked out again, as
   * moving an item also changes the room of the pools of its people.
   */
  evaluate(changes: readonly LoadChange[]): LoadResult {
    let overAfter = this.overTotal;
    let worse: LoadCell | undefined;
    for (const [key, items] of this.changed(changes)) {
      const at = this.sprints.get(key);
      if (!at) continue;
      const before = this.cells.get(key);
      for (const cell of before?.values() ?? []) if (cell.over) overAfter--;
      for (const cell of this.cellsOf(at, items).values()) {
        if (!cell.over) continue;
        overAfter++;
        const was = before?.get(cellKey(cell));
        const had = was ? Math.min(0, was.capacity - was.load) : 0;
        if (!worse && cell.capacity - cell.load < had - EPS) worse = cell;
      }
    }
    return { overBefore: this.overTotal, overAfter, ...(worse ? { worse } : {}) };
  }

  /** The items of each team sprint the changes touch, as they would be. */
  private changed(changes: readonly LoadChange[]): Map<string, LoadItem[]> {
    const touched = new Map<string, LoadItem[]>();
    const itemsAt = (key: string): LoadItem[] => {
      let list = touched.get(key);
      if (!list) touched.set(key, (list = [...(this.loads.get(key) ?? [])]));
      return list;
    };
    for (const change of changes) {
      const at = this.itemAt.get(change.id);
      if (!at) continue;
      const from = itemsAt(at.key);
      const index = from.findIndex((i) => i.id === change.id);
      if (index < 0) continue;
      const [item] = from.splice(index, 1) as [LoadItem];
      const to = change.sprint === undefined ? at.key : keyOf(at.team, change.sprint);
      itemsAt(to).push(change.person === undefined ? item : { ...item, assignee: change.person });
    }
    return touched;
  }
}
