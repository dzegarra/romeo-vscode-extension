import type { WiqlAnswer } from "../azdo/endpoints/wiql";
import { buildList } from "../core/myWork/buildList";
import type { MyWorkList, WorkItem } from "../core/myWork/model";
import { myWorkQuery } from "../core/myWork/query";
import type { ProcessModel, TeamBacklogModel } from "../core/process/model";
import type { SprintGroup } from "../core/sprints/model";
import { workItemKey } from "./data/collections";
import { rowToItem } from "./data/items";
import type { Reader } from "./data/reader";

// The items of the chosen iterations that are not current sprints (014 plan "Decisions"): the same
// query as 004 with those paths, then ONE batch read of the ids (with relations), then 004's
// `buildList`. Related items (parents, children, ancestors) are not read: a task whose parent is
// unknown stands as its own row. Called only when the choice changes and on Refresh.

export interface IterationReads {
  meId: string;
  process: ProcessModel;
  /** Backlog model per team id (undefined for a team without one). */
  backlogs: ReadonlyMap<string, TeamBacklogModel | undefined>;
  resolvedCountsAsDone?: boolean;
  query: (wiql: string) => Promise<WiqlAnswer>;
  /** The organization's reader (036): the items land in the shared layer. */
  reader: Reader;
}

export interface IterationItems {
  list: MyWorkList;
  items: ReadonlyMap<number, WorkItem>;
}

export async function loadIterationItems(
  reads: IterationReads,
  groups: readonly SprintGroup[],
): Promise<IterationItems> {
  const wiql = myWorkQuery(groups.map((g) => g.sprint.path));
  const ids = wiql ? (await reads.query(wiql)).ids : [];
  const items = new Map<number, WorkItem>();
  if (ids.length > 0) {
    // Read again whatever the layer holds: today's read at each choice and Refresh.
    await reads.reader.want(ids, [], { relations: true, feature: "timeline", force: true });
    for (const id of ids) {
      const row = reads.reader.collections.workItems.get(workItemKey(reads.reader.org, id));
      if (row) items.set(id, rowToItem(row));
    }
  }
  const list = buildList({
    meId: reads.meId,
    mine: ids.filter((id) => items.has(id)),
    items,
    groups,
    backlogs: reads.backlogs,
    process: reads.process,
    resolvedCountsAsDone: reads.resolvedCountsAsDone === true,
  });
  return { list, items };
}
