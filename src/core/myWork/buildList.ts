import { openPredecessors, DEFAULT_DONE_FOR_DEPENDENCIES } from "../links/openPredecessors";
import { parseRelations } from "../links/parseRelations";
import type { LevelKind, ProcessModel, StateCategory, TeamBacklogModel } from "../process/model";
import { classify, isClosed } from "../process/stateCategory";
import { levelOfType } from "../process/teamBacklog";
import type { SprintGroup, Team } from "../sprints/model";
import { pathIsUnder, samePath } from "../sprints/paths";
import { breadcrumb } from "./breadcrumbs";
import { num, parentOf, person, stateOf, str, tagsOf, typeOf } from "./fields";
import type {
  BoardMarker,
  BranchRef,
  CardDeps,
  DepItem,
  PullRequestRef,
  CardList,
  MyWorkGroup,
  MyWorkList,
  TaskRow,
  WorkItem,
  WorkItemCard,
} from "./model";

// The sprint list (004/FR-003..FR-008, FR-011): a pure function of the query result, the items
// read, the sprints (003) and the backlog models (002). No process name appears here
// (constitution I): levels come from each team's backlog model.

export interface BuildListInput {
  meId: string;
  /** The ids the sprint query returned. */
  mine: readonly number[];
  /** Every item read: mine, and the parents, children, predecessors, duplicates and ancestors. */
  items: ReadonlyMap<number, WorkItem>;
  groups: readonly SprintGroup[];
  /** Backlog model per team id; undefined for a team without one (no area, API-TEAM-17). */
  backlogs: ReadonlyMap<string, TeamBacklogModel | undefined>;
  process: ProcessModel;
  doneForDependencies?: readonly StateCategory[];
  /** `romeo-azdo.resolvedCountsAsDone`: Resolved items are classified as Completed. Off by default. */
  resolvedCountsAsDone?: boolean;
  /** 004 story 5: computed by boardVisibility.ts; undefined = no marker. */
  boardMarker?: (item: WorkItem, group: SprintGroup) => BoardMarker | undefined;
  /**
   * Each item is a card in one sprint only: a parent whose tasks of mine sit in several sprints goes
   * to its own sprint when listed, else the first, with my rows of every sprint. Off: one card per sprint.
   */
  oneCardPerItem?: boolean;
}

type Level = LevelKind | "other";

/** The team whose model classifies an item: the one owning its area, else the first of the sprint. */
function teamFor(
  item: WorkItem,
  group: SprintGroup,
  backlogs: BuildListInput["backlogs"],
): TeamBacklogModel | undefined {
  const area = str(item, "System.AreaPath");
  const withModel = group.teams.filter((t) => backlogs.get(t.id));
  const owner: Team | undefined = withModel.find((t) =>
    t.areas.some((a) => pathIsUnder(area, a.value, a.includeChildren)),
  );
  const team = owner ?? withModel[0];
  return team ? backlogs.get(team.id) : undefined;
}

function levelOf(item: WorkItem, backlog: TeamBacklogModel | undefined): Level {
  return (backlog && levelOfType(backlog, typeOf(item))?.kind) ?? "other";
}

export function buildList(input: BuildListInput): MyWorkList {
  const { items, process, meId } = input;
  const done = input.doneForDependencies ?? DEFAULT_DONE_FOR_DEPENDENCIES;
  const category = (w: WorkItem) =>
    classify(process, typeOf(w), stateOf(w), {
      resolvedCountsAsDone: input.resolvedCountsAsDone === true,
    });
  // The sprints the followed teams know, by path: names and dates of the hover chain (018 FR-010).
  const sprintByPath = new Map<string, { name: string; start?: string; finish?: string }>();
  const teamByPath = new Map<string, string>();
  for (const g of input.groups) {
    const first = g.teams.find((t) => input.backlogs.get(t.id)) ?? g.teams[0];
    if (first) teamByPath.set(g.sprint.path.toLowerCase(), first.name);
  }
  for (const g of input.groups)
    for (const sp of [g.sprint, ...g.teams.flatMap((t) => t.sprints)])
      sprintByPath.set(sp.path.toLowerCase(), {
        name: sp.name,
        ...(sp.start ? { start: sp.start } : {}),
        ...(sp.finish ? { finish: sp.finish } : {}),
      });
  /** A sprint by its path: the known one, else its name from the path (no dates); the project root is no sprint. */
  const sprintOf = (path: string): DepItem["sprint"] => {
    const known = sprintByPath.get(path.toLowerCase());
    if (known || !path.includes("\\")) return known;
    return { name: path.split("\\").at(-1) ?? path };
  };
  const mineSet = new Set(input.mine);
  const isMine = (w: WorkItem) => person(w, "System.AssignedTo")?.id === meId;

  // Where each card goes, sprint by sprint: the card ids, my task rows inside them, their backlog.
  const placed = input.groups.map((group) => {
    // The card id of every item of mine in this sprint, and which of my task-level items go inside.
    const cardIds = new Map<number, Level>();
    const myRowsOf = new Map<number, Set<number>>();
    const backlogOf = new Map<number, TeamBacklogModel | undefined>();
    const mineHere = input.mine
      .map((id) => items.get(id))
      .filter(
        (w): w is WorkItem =>
          w !== undefined && samePath(str(w, "System.IterationPath"), group.sprint.path),
      );

    for (const w of mineHere) {
      const backlog = teamFor(w, group, input.backlogs);
      backlogOf.set(w.id, backlog);
      const level = levelOf(w, backlog);
      if (level !== "task") {
        cardIds.set(w.id, level);
        continue;
      }
      // A task-level item goes inside the card of its nearest requirement-level ancestor (FR-003).
      let ancestor: WorkItem | undefined;
      const seen = new Set([w.id]);
      for (let p = parentOf(w); p !== undefined && !seen.has(p);) {
        seen.add(p);
        const a = items.get(p);
        if (!a) break;
        if (levelOf(a, backlog) === "requirement") {
          ancestor = a;
          break;
        }
        p = parentOf(a);
      }
      if (ancestor) {
        backlogOf.set(ancestor.id, backlog);
        cardIds.set(ancestor.id, "requirement");
        const set = myRowsOf.get(ancestor.id) ?? new Set<number>();
        set.add(w.id);
        myRowsOf.set(ancestor.id, set);
      } else {
        cardIds.set(w.id, "task");
      }
    }
    return { group, cardIds, myRowsOf, backlogOf };
  });
  if (input.oneCardPerItem) oneCardPerItem(placed, items);

  const groups: MyWorkGroup[] = placed.map(({ group, cardIds, myRowsOf, backlogOf }) => {
    const cards: WorkItemCard[] = [];
    const others: WorkItemCard[] = [];
    for (const [id, level] of cardIds) {
      const w = items.get(id);
      if (!w) continue;
      const backlog = backlogOf.get(id);
      const card = buildCard(w, level, backlog, myRowsOf.get(id));
      if (input.boardMarker && mineSet.has(id)) {
        const marker = input.boardMarker(w, group);
        if (marker) card.boardMarker = marker;
      }
      (level === "portfolio" || level === "other" ? others : cards).push(card);
    }
    const sortKey = (c: WorkItemCard) => c.order ?? Number.POSITIVE_INFINITY;
    const sorted = (list: WorkItemCard[]) =>
      list.sort((a, b) => sortKey(a) - sortKey(b) || a.id - b.id);
    return {
      sprint: group.sprint,
      teams: group.teams.map((t) => ({ id: t.id, name: t.name })),
      cards: fold(sorted(cards)),
      other: fold(sorted(others)),
    };
  });

  return { groups };

  function buildCard(
    w: WorkItem,
    level: Level,
    backlog: TeamBacklogModel | undefined,
    myRows: Set<number> | undefined,
  ): WorkItemCard {
    const links = parseRelations(w.relations);
    const cat = category(w);
    // Rows: every task-level child of any assignee (FR-005), and their task-level children one level down.
    const rows: TaskRow[] = [];
    let unreadable = 0;
    const addRows = (childIds: readonly number[], depth: 1 | 2) => {
      for (const cid of childIds) {
        const c = items.get(cid);
        if (!c) {
          unreadable++;
          continue;
        }
        if (levelOf(c, backlog) !== "task") continue; // a requirement child is its own card (Scrum #33)
        rows.push(taskRow(c, depth));
        if (depth === 1) addRows(parseRelations(c.relations).children, 2);
      }
    };
    if (w.relations) addRows(links.children, 1);
    // Without relations (a context card read with fields only), my rows still show.
    for (const id of myRows ?? []) {
      if (!rows.some((r) => r.id === id)) {
        const c = items.get(id);
        if (c) rows.push(taskRow(c, parentOf(c) === w.id ? 1 : 2));
      }
    }
    rows.sort((a, b) => a.id - b.id);

    const preds = links.predecessors.map((id) => {
      const p = items.get(id);
      return p ? { id, category: category(p) } : { id };
    });
    const waiting = openPredecessors(preds, cat, done);
    const assignee = person(w, "System.AssignedTo");
    const changedBy = person(w, "System.ChangedBy")?.id;
    const order = num(w, backlog?.fieldRoles.order);
    const effort = num(w, backlog?.fieldRoles.effort);
    const waitingOn = waiting.open.flatMap((id) => {
      const p = items.get(id);
      const who = p ? person(p, "System.AssignedTo")?.displayName : undefined;
      return p
        ? [
            {
              id,
              title: str(p, "System.Title"),
              state: stateOf(p),
              category: category(p),
              ...(who ? { assignee: who } : {}),
            },
          ]
        : [];
    });
    const dep = (id: number): DepItem => {
      const p = items.get(id);
      if (!p) return { id };
      const path = str(p, "System.IterationPath");
      const sprint = sprintOf(path);
      const team = teamByPath.get(path.toLowerCase());
      return {
        id,
        title: str(p, "System.Title"),
        type: typeOf(p),
        state: stateOf(p),
        category: category(p),
        ...(path ? { iterationPath: path } : {}),
        ...(sprint ? { sprint } : {}),
        ...(team ? { team } : {}),
      };
    };
    const ownSprint = sprintOf(str(w, "System.IterationPath"));
    const deps: CardDeps = {
      ...(ownSprint ? { sprint: ownSprint } : {}),
      predecessors: [...new Set(links.predecessors)].map(dep),
      successors: [...new Set(links.successors)].map(dep),
    };
    return {
      id: w.id,
      title: str(w, "System.Title"),
      type: typeOf(w),
      state: stateOf(w),
      category: cat,
      level,
      ...(assignee ? { assignee } : {}),
      ...(w.rev !== undefined ? { rev: w.rev } : {}),
      ...(changedBy !== undefined ? { changedById: changedBy } : {}),
      notAssignedToMe: !isMine(w),
      ...(order !== undefined ? { order } : {}),
      areaPath: str(w, "System.AreaPath"),
      iterationPath: str(w, "System.IterationPath"),
      breadcrumb: breadcrumb(w, items),
      rows,
      unreadableChildren: unreadable,
      waitingFor: waiting.open,
      waitingOn,
      ...(deps.predecessors.length || deps.successors.length ? { deps } : {}),
      tags: tagsOf(w),
      fields: w.fields,
      ...(effort !== undefined ? { effort } : {}),
      waitingUnknown: waiting.unknown,
      ...(links.duplicateOf !== undefined ? { duplicateOf: links.duplicateOf } : {}),
      duplicates: links.duplicates,
      ...(links.duplicateOf !== undefined || links.duplicates.length
        ? {
            duplicateItems: {
              ...(links.duplicateOf !== undefined ? { of: dep(links.duplicateOf) } : {}),
              by: [...new Set(links.duplicates)].map(dep),
            },
          }
        : {}),
      related: links.related,
      devLinkCount: links.development.filter((d) => d.kind !== "other").length,
      ...devRefs([w, ...rows.map((r) => items.get(r.id)).filter((x) => x !== undefined)]),
      // Without the item's relations (a context card) its own links are not known.
      ...(w.relations
        ? (({ branchRefs, pullRequestRefs }) => ({
            ownBranchRefs: branchRefs,
            ownPullRequestRefs: pullRequestRefs,
          }))(devRefs([w]))
        : {}),
    };
  }

  function taskRow(c: WorkItem, depth: 1 | 2): TaskRow {
    const assignee = person(c, "System.AssignedTo");
    const { pullRequestRefs, branchRefs } = devRefs([c]);
    return {
      id: c.id,
      title: str(c, "System.Title"),
      type: typeOf(c),
      state: stateOf(c),
      category: category(c),
      ...(assignee ? { assignee } : {}),
      mine: isMine(c),
      depth,
      ...(pullRequestRefs.length ? { pullRequestRefs } : {}),
      ...(branchRefs.length ? { branchRefs } : {}),
      areaPath: str(c, "System.AreaPath"),
      iterationPath: str(c, "System.IterationPath"),
    };
  }
}

interface Placement {
  group: SprintGroup;
  cardIds: Map<number, Level>;
  myRowsOf: Map<number, Set<number>>;
  backlogOf: Map<number, TeamBacklogModel | undefined>;
}

/** Keeps each card in one sprint: its own when listed, else the first; my rows move with it. */
function oneCardPerItem(placed: Placement[], items: ReadonlyMap<number, WorkItem>): void {
  const where = new Map<number, Placement[]>();
  for (const p of placed)
    for (const id of p.cardIds.keys()) where.set(id, [...(where.get(id) ?? []), p]);
  for (const [id, list] of where) {
    if (list.length < 2) continue;
    const path = items.get(id) ? str(items.get(id)!, "System.IterationPath") : "";
    const home = list.find((p) => samePath(path, p.group.sprint.path)) ?? list[0]!;
    for (const p of list) {
      if (p === home) continue;
      const rows = p.myRowsOf.get(id);
      if (rows) home.myRowsOf.set(id, new Set([...(home.myRowsOf.get(id) ?? []), ...rows]));
      p.cardIds.delete(id);
      p.myRowsOf.delete(id);
    }
  }
}

/**
 * The branches and pull requests linked to a card's item and its task-level rows (010 T007,
 * FR-019): a bug inside a card gives its links to the card. Sorted, each once. No request: the
 * relations are already read (004/SC-002).
 */
export function devRefs(items: readonly WorkItem[]): {
  branchRefs: BranchRef[];
  pullRequestRefs: PullRequestRef[];
} {
  const branches = new Map<string, BranchRef>();
  const prs = new Map<string, PullRequestRef>();
  for (const w of items)
    for (const d of parseRelations(w.relations).development) {
      if (d.kind === "branch")
        branches.set(`${d.repositoryId}/${d.branch}`.toLowerCase(), {
          repoId: d.repositoryId,
          branch: d.branch,
        });
      else if (d.kind === "pullRequest")
        prs.set(`${d.repositoryId}/${d.pullRequestId}`.toLowerCase(), {
          repoId: d.repositoryId,
          id: d.pullRequestId,
        });
    }
  return {
    branchRefs: [...branches.values()].sort(
      (a, b) => a.repoId.localeCompare(b.repoId) || a.branch.localeCompare(b.branch),
    ),
    pullRequestRefs: [...prs.values()].sort(
      (a, b) => a.repoId.localeCompare(b.repoId) || a.id - b.id,
    ),
  };
}

/** Closed cards (Completed, Removed) are folded at the end; Resolved (unless it counts as done) and Unknown stay open (FR-007). */
export function fold(cards: readonly WorkItemCard[]): CardList {
  return {
    open: cards.filter((c) => !isClosed(c.category)),
    closed: cards.filter((c) => isClosed(c.category)),
  };
}

/** "3 of 4 done": closed rows over all rows. */
export function taskSummary(card: Pick<WorkItemCard, "rows">): { done: number; total: number } {
  return { done: card.rows.filter((r) => isClosed(r.category)).length, total: card.rows.length };
}
