import { prNotes, type PrNoteSource } from "../pullRequests/notes";
import type { DetailsInputs } from "../details/inputs";
import type { WorkItemCard, MyWorkList, MyWorkGroup } from "../myWork/model";
import type { Classified, ProcessModel, TeamBacklogModel } from "../process/model";
import { sameName } from "../process/names";
import type {
  BranchFacts,
  BranchRef,
  PullRequestFact,
  PullRequestFacts,
  ReviewFacts,
} from "../sidebar/inputs";
import type { TimelineModel, TimelineRow } from "../timeline/types";
import {
  buildMenuFlags,
  type MenuEnvironment,
  type PullRequestMenuInput,
  type WorkItemMenuInput,
} from "./flags";
import { menuLevelOf, type MenuFlags } from "./target";

// What each view hands `buildMenuFlags` (017 T008): the inputs are read from data the view models
// already hold, never from a request (SC-004). Pure.

/** The flags of every target a view draws, keyed `kind:id` (the `menuFlags` message). */
export type MenuFlagsMap = Record<string, MenuFlags>;

const known = <T>(k: { status: string; value?: T }): T | undefined =>
  k.status === "known" ? k.value : undefined;

/** The facts the three views share. `onTimeline`: the ids on the timeline; undefined: not known. */
export interface MenuViewContext {
  /** The open project (the connection's). */
  project?: string;
  process?: ProcessModel;
  branches: BranchFacts;
  pullRequests: PullRequestFacts;
  reviews?: ReviewFacts;
  /** The default branch of the open repository (API-GIT-1), read once per project. */
  defaultBranch?: string;
  onTimeline?: ReadonlySet<number>;
  /** 020: the behind counts and default branches, for Restart merge and Retarget. */
  prNotes?: PrNoteSource;
  /** Whether a run is held for the PR (by key), from the CI already read; unset: not known. */
  hasRun?: (key: string) => boolean;
  /** 052: the card of the PR holds events to dismiss. */
  hasEvents?: (key: string) => boolean;
  /** 025: the work item has a broken team rule with a fix. */
  hasFix?: (id: number) => boolean;
  /** 054: the work item has an active team rule alert (Snooze…). */
  canSnooze?: (id: number) => boolean;
  /** 054: the work item has a snoozed team rule alert (Unsnooze…). */
  hasSnoozed?: (id: number) => boolean;
  /** 029: a fill entry applies to the work item (its card's `fillFields` is not empty). */
  hasFill?: (id: number) => boolean;
}

/** The repository open in this window is the one of the checked out branch (no extra request). */
export function menuEnvironment(ctx: MenuViewContext): MenuEnvironment {
  const current = known<BranchRef | null>(ctx.branches.current);
  return {
    ...(ctx.project !== undefined ? { project: ctx.project } : {}),
    ...(current ? { openRepoId: current.repoId } : {}),
    ...(ctx.defaultBranch !== undefined ? { defaultBranch: ctx.defaultBranch } : {}),
    branches: ctx.branches,
    pullRequests: ctx.pullRequests,
  };
}

/** The category of a state of a type, from the process; `Unknown` when it is not there. */
export function categoryOfState(
  process: ProcessModel | undefined,
  type: string,
  state: string,
): Classified {
  const t = process?.types.find((x) => sameName(x.name, type));
  return t?.states.find((s) => sameName(s.name, state))?.category ?? "Unknown";
}

export interface ItemFact {
  id: number;
  type: string;
  category: Classified;
  /** Unset: the open project's. */
  project?: string;
  /** Unset: not known (no Create branch). */
  branchRefs?: readonly BranchRef[];
}

/** The input of one work item for a team (the team's backlog; none: level `other`). */
export function workItemInput(
  f: ItemFact,
  team: TeamBacklogModel | undefined,
  ctx: Pick<
    MenuViewContext,
    "project" | "process" | "onTimeline" | "hasFix" | "hasFill" | "canSnooze" | "hasSnoozed"
  >,
): WorkItemMenuInput {
  const project = f.project ?? ctx.project;
  return {
    id: f.id,
    level: menuLevelOf(team, f.type),
    ...(project !== undefined ? { project } : {}),
    stateListKnown: ctx.process?.types.some((t) => sameName(t.name, f.type) && t.states.length > 0),
    ...(team
      ? {
          bugPlacement: team.bugPlacement,
          hasTaskLevel: team.levels.some((l) => l.kind === "task"),
        }
      : {}),
    ...(f.category === "Unknown"
      ? {}
      : { closed: f.category === "Completed" || f.category === "Removed" }),
    ...(f.branchRefs ? { branch: f.branchRefs[0] ?? null } : {}),
    ...(ctx.onTimeline ? { onTimeline: ctx.onTimeline.has(f.id) } : {}),
    ...(ctx.hasFix?.(f.id) ? { hasFix: true } : {}),
    ...(ctx.canSnooze?.(f.id) ? { canSnooze: true } : {}),
    ...(ctx.hasSnoozed?.(f.id) ? { hasSnoozed: true } : {}),
    ...(ctx.hasFill?.(f.id) ? { hasFill: true } : {}),
  };
}

/** The input of a pull request from 008's fact; `review`: it waits for my review (009). */
export function pullRequestInput(
  p: PullRequestFact,
  review: boolean,
  ctx: Pick<MenuViewContext, "onTimeline" | "hasRun" | "hasEvents" | "prNotes">,
  all: readonly PullRequestFact[] = [],
): PullRequestMenuInput {
  const notes = ctx.prNotes ? prNotes(p, all, ctx.prNotes) : {};
  return {
    key: p.key,
    id: p.id,
    branch: { repoId: p.repoId, branch: p.sourceBranch },
    workItems: p.workItemIds,
    state: {
      open: p.status === "active",
      draft: p.isDraft,
      mine: p.mine,
      ciFailed: p.ci === "failed",
      review,
      ...(notes.behind ? { behind: true } : {}),
      ...(notes.retarget ? { retarget: true } : {}),
    },
    ...(ctx.onTimeline ? { onTimeline: p.workItemIds.some((id) => ctx.onTimeline?.has(id)) } : {}),
    ...(ctx.hasRun?.(p.key) ? { hasRun: true } : {}),
    ...(ctx.hasEvents?.(p.key) ? { hasEvents: true } : {}),
    // 054: from the fact, whose rules hold the active lines and the snoozed ones apart.
    ...(p.status === "active" && (p.rules?.warnings.length || p.rules?.reviewerNote?.length)
      ? { canSnooze: true }
      : {}),
    ...(p.status === "active" && p.rules?.snoozed?.length ? { hasSnoozed: true } : {}),
  };
}

/** Every pull request fact 008 and 009 hold (mine, linked, waiting for my review); may repeat one. */
export const heldPullRequests = (
  ctx: Pick<MenuViewContext, "pullRequests" | "reviews">,
): PullRequestFact[] => [
  ...(known(ctx.pullRequests.mine) ?? []),
  ...Object.values(known(ctx.pullRequests.linked) ?? {}),
  ...(ctx.reviews ? (known(ctx.reviews.waiting) ?? []).map((r) => r.pr) : []),
];

/** Every pull request 008 and 009 hold, once (mine first), for the views that draw them. */
export function pullRequestInputs(
  ctx: Pick<
    MenuViewContext,
    "pullRequests" | "reviews" | "onTimeline" | "hasRun" | "hasEvents" | "prNotes"
  >,
  only?: (p: PullRequestFact) => boolean,
): PullRequestMenuInput[] {
  const waiting = new Set(
    (ctx.reviews ? (known(ctx.reviews.waiting) ?? []) : []).map((r) => r.pr.key),
  );
  const all = heldPullRequests(ctx);
  const seen = new Set<string>();
  return all
    .filter((p) => !seen.has(p.key) && seen.add(p.key) && (only?.(p) ?? true))
    .map((p) => pullRequestInput(p, waiting.has(p.key), ctx, known(ctx.pullRequests.mine) ?? []));
}

const teamOf = (
  group: MyWorkGroup,
  backlogs: ReadonlyMap<string, TeamBacklogModel | undefined> | undefined,
): TeamBacklogModel | undefined => {
  for (const t of group.teams) {
    const b = backlogs?.get(t.id);
    if (b) return b;
  }
  return undefined;
};

/** The cards of a list and their task rows, each with the backlog of its group's team. */
export function listItemInputs(
  list: MyWorkList,
  backlogs: ReadonlyMap<string, TeamBacklogModel | undefined> | undefined,
  ctx: Pick<
    MenuViewContext,
    "project" | "process" | "onTimeline" | "hasFix" | "hasFill" | "canSnooze" | "hasSnoozed"
  >,
): WorkItemMenuInput[] {
  const out: WorkItemMenuInput[] = [];
  for (const g of list.groups) {
    const team = teamOf(g, backlogs);
    const cards: WorkItemCard[] = [
      ...g.cards.open,
      ...g.cards.closed,
      ...g.other.open,
      ...g.other.closed,
    ];
    for (const c of cards) {
      out.push(workItemInput({ ...c, branchRefs: c.branchRefs }, team, ctx));
      // A task row has no branches of its own here: with none on the card it has none either.
      for (const r of c.rows)
        out.push(
          workItemInput(
            {
              id: r.id,
              type: r.type,
              category: r.category,
              ...(c.branchRefs.length === 0 ? { branchRefs: [] } : {}),
            },
            team,
            ctx,
          ),
        );
    }
  }
  return out;
}

/** The flags of the sidebar's targets. */
export function sidebarMenuFlags(
  list: MyWorkList,
  backlogs: ReadonlyMap<string, TeamBacklogModel | undefined> | undefined,
  ctx: MenuViewContext,
): MenuFlagsMap {
  return buildMenuFlags(
    { workItems: listItemInputs(list, backlogs, ctx), pullRequests: pullRequestInputs(ctx) },
    menuEnvironment(ctx),
  );
}

/** What the timeline rows draw: the work items (an item row, a task row, a PR row's task). */
export function timelineItems(model: TimelineModel): ItemFact[] {
  const out = new Map<number, ItemFact>();
  const visit = (rows: readonly TimelineRow[]) => {
    for (const row of rows) {
      for (const ref of [row.label.ref, row.label.linkedRef])
        if (ref?.kind === "item" && !out.has(ref.id))
          out.set(ref.id, { id: ref.id, type: ref.type.name, category: ref.state.category });
      if (row.children) visit(row.children);
    }
  };
  for (const s of model.sections) visit(s.rows);
  for (const p of model.personSections) for (const s of p.sections) visit(s.rows);
  return [...out.values()];
}

/**
 * The flags of the timeline's targets. `branchRefs` of an item, when the sidebar's list holds it;
 * the timeline itself knows none.
 */
export function timelineMenuFlags(
  model: TimelineModel,
  team: TeamBacklogModel | undefined,
  ctx: MenuViewContext,
  branchRefsOf: (id: number) => readonly BranchRef[] | undefined,
): MenuFlagsMap {
  const items = timelineItems(model);
  const ids = new Set(items.map((i) => i.id));
  const withTimeline = { ...ctx, onTimeline: ids };
  const refs = (id: number) => branchRefsOf(id);
  return buildMenuFlags(
    {
      workItems: items.map((i) => {
        const branchRefs = refs(i.id);
        return workItemInput({ ...i, ...(branchRefs ? { branchRefs } : {}) }, team, withTimeline);
      }),
    },
    menuEnvironment(withTimeline),
  );
}

/**
 * The flags of the Details page's targets: the item, its tasks and parents (the linked items the
 * store read), the pull requests of the item and the branch rows.
 */
export function detailsMenuFlags(inputs: DetailsInputs, ctx: MenuViewContext): MenuFlagsMap {
  const { item } = inputs;
  if (!item) return {};
  const process = inputs.process ?? ctx.process;
  const c = { ...ctx, ...(process ? { process } : {}) };
  const branchRefs = inputs.card?.branchRefs;
  const ids = new Set([item.id, ...inputs.linked.map((l) => l.id)]);
  const items: WorkItemMenuInput[] = [
    workItemInput(
      {
        id: item.id,
        type: item.type,
        category: categoryOfState(process, item.type, item.state),
        project: item.project,
        ...(branchRefs ? { branchRefs } : {}),
      },
      inputs.team,
      c,
    ),
    ...[...inputs.linked, ...(inputs.ancestors ?? [])].map((l) =>
      workItemInput(
        { id: l.id, type: l.type, category: categoryOfState(process, l.type, l.state) },
        inputs.team,
        c,
      ),
    ),
  ];
  return buildMenuFlags(
    {
      workItems: items,
      pullRequests: pullRequestInputs(c, (p) => p.workItemIds.some((id) => ids.has(id))),
      ...(branchRefs ? { branches: branchRefs } : {}),
    },
    menuEnvironment(c),
  );
}

/** The same ids in both sets. */
export function sameIds(a: ReadonlySet<number>, b: ReadonlySet<number>): boolean {
  return a.size === b.size && [...a].every((id) => b.has(id));
}
