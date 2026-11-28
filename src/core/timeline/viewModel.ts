import type { WorkItem, WorkItemCard, MyWorkList } from "../myWork/model";
import type { ProcessModel } from "../process/model";
import { isClosed, stateInfo } from "../process/stateCategory";
import type { BranchFacts, PullRequestFacts } from "../sidebar/inputs";
import { NO_PULL_REQUEST_FACTS } from "../sidebar/inputs";
import { STATION_NAMES, buildTrack } from "../sidebar/track";
import type { Team } from "../sprints/model";
import { buildAxis, isCurrent, unionWorkingDays, type AxisIteration } from "./axis";
import { buildSections, type SectionEntry, type SectionId } from "./sections";
import { stateSpans, type StateUpdate } from "./states";
import type { IterationChoice, RowLabel, TimelineModel, TimelineRow } from "./types";

// The view model of the Sprint timeline (014 US1; FR-002..FR-004): plain data the host already
// has in, a `TimelineModel` out. No process name is written here (constitution I).

export interface ViewModelInput {
  /** 004's list for the chosen iterations (current sprints, plus other chosen ones); undefined while loading. */
  list?: MyWorkList;
  /** Every item read for the list: `System.StateChangeDate` and `System.CreatedDate` come from here. */
  items: ReadonlyMap<number, WorkItem>;
  process: ProcessModel;
  /** The followed teams with their sprints; undefined while loading. */
  teams?: readonly Team[];
  /** Chosen iteration ids; undefined: the current sprint of each team. */
  chosenIds?: readonly string[];
  /** Updates read per item id (API-WI-6); a missing id is unread, so its bar is approximate. */
  updates: ReadonlyMap<number, readonly StateUpdate[]>;
  /** Ids whose history is being read now (footer text). */
  pending?: ReadonlySet<number>;
  pullRequests?: PullRequestFacts;
  branches: Pick<BranchFacts, "current" | "worktrees">;
  now: Date;
  showWeekends?: boolean;
  dimCompleted?: boolean;
  /** The user's fold choices per section. */
  folded?: Partial<Record<SectionId, boolean>>;
}

const hex = (c: string | undefined): string | undefined =>
  c ? (c.startsWith("#") ? c : `#${c}`) : undefined;

const BARE_STATIONS: ReadonlySet<string> = new Set(Object.values(STATION_NAMES));

/** The ids of the iterations drawn. */
export function chosenIterationIds(
  teams: readonly Team[],
  chosenIds: readonly string[] | undefined,
): Set<string> {
  if (chosenIds) return new Set(chosenIds);
  return new Set(teams.flatMap((t) => (t.current ? [t.current.id] : [])));
}

/** The iterations of the picker: every sprint of every team, by team. */
export function iterationChoices(
  teams: readonly Team[],
  chosenIds: readonly string[] | undefined,
  now: Date,
): IterationChoice[] {
  const chosen = chosenIterationIds(teams, chosenIds);
  return teams.flatMap((team) =>
    team.sprints.map((s) => ({
      id: s.id,
      name: s.name,
      team: team.name,
      ...(s.start ? { start: s.start } : {}),
      ...(s.finish ? { finish: s.finish } : {}),
      current:
        team.current?.id === s.id ||
        s.timeFrame === "current" ||
        (s.start !== undefined &&
          s.finish !== undefined &&
          isCurrent({ start: s.start, finish: s.finish }, now)),
      chosen: chosen.has(s.id),
    })),
  );
}

interface Listed {
  card: WorkItemCard;
  teams: { id: string; name: string }[];
}

/** The cards in 004's order, open then closed of each sprint (US1-1). */
function listed(list: MyWorkList, chosen: ReadonlySet<string>): Listed[] {
  return list.groups
    .filter((g) => chosen.has(g.sprint.id))
    .flatMap((group) =>
      [...group.cards.open, ...group.other.open, ...group.cards.closed, ...group.other.closed].map(
        (card) => ({ card, teams: group.teams }),
      ),
    );
}

/** The ids whose history should be read: the rows now drawn that have no history yet. */
export function historyIds(input: ViewModelInput): number[] {
  if (!input.list || !input.teams) return [];
  const chosen = chosenIterationIds(input.teams, input.chosenIds);
  return [...new Set(listed(input.list, chosen).map((l) => l.card.id))].filter(
    (id) => !input.updates.has(id),
  );
}

function refOf(card: WorkItemCard, process: ProcessModel): RowLabel["ref"] {
  const type = process.types.find((t) => t.name === card.type);
  const color = hex(stateInfo(process, card.type, card.state)?.color);
  return {
    kind: "item",
    id: card.id,
    type: { name: card.type, color: hex(type?.color) ?? "#888888", icon: type?.icon ?? "" },
    state: {
      name: card.state,
      category: card.category,
      ...(color && card.category !== "Unknown" ? { color } : {}),
    },
  };
}

export function buildTimelineModel(input: ViewModelInput): TimelineModel {
  const { list, teams, process, now } = input;
  const footerOf = (rows: readonly number[]): TimelineModel["footer"] => {
    const n = rows.filter((id) => input.pending?.has(id)).length;
    return {
      loading: n ? `Loading the state history of ${n} work item${n === 1 ? "" : "s"}` : "",
      asleep: [],
    };
  };
  if (!list || !teams)
    return { iterations: [], sections: [], footer: { loading: "", asleep: [] }, state: "loading" };

  const iterations = iterationChoices(teams, input.chosenIds, now);
  const chosen = chosenIterationIds(teams, input.chosenIds);
  const dated: AxisIteration[] = [];
  for (const it of iterations) {
    if (it.chosen && it.start && it.finish && !dated.some((d) => d.id === it.id))
      dated.push({ id: it.id, name: it.name, start: it.start, finish: it.finish });
  }
  const drawnTeams = teams.filter((t) => t.sprints.some((s) => chosen.has(s.id)));
  const axis = buildAxis({
    iterations: dated,
    workingDays: unionWorkingDays(drawnTeams.map((t) => t.workingDays)),
    now,
    ...(input.showWeekends ? { showWeekends: true } : {}),
  });
  if (!axis)
    return { iterations, sections: [], footer: { loading: "", asleep: [] }, state: "noDates" };

  const pullRequests = input.pullRequests ?? NO_PULL_REQUEST_FACTS;
  const current = input.branches.current;
  const here = (card: WorkItemCard): boolean =>
    current.status === "known" &&
    current.value !== null &&
    card.branchRefs.some(
      (b) =>
        b.repoId.toLowerCase() === current.value?.repoId.toLowerCase() &&
        b.branch === current.value.branch,
    );
  const twoTeams = drawnTeams.length >= 2;

  const seen = new Set<number>();
  const entries: SectionEntry[] = [];
  for (const { card, teams: owners } of listed(list, chosen)) {
    if (seen.has(card.id)) continue;
    seen.add(card.id);
    const w = input.items.get(card.id);
    const text = (field: string): string | undefined => {
      const v = w?.fields[field];
      return typeof v === "string" ? v : undefined;
    };
    const updates = input.updates.get(card.id);
    const states = stateSpans({
      type: card.type,
      state: card.state,
      ...(text("System.StateChangeDate")
        ? { stateChangedAt: text("System.StateChangeDate")! }
        : {}),
      ...(text("System.CreatedDate") ? { createdAt: text("System.CreatedDate")! } : {}),
      ...(updates ? { updates } : {}),
      model: process,
      days: axis.days,
      now,
    });

    const closed = isClosed(card.category);
    const track = buildTrack({ card, process, pullRequests, branches: input.branches });
    const lookAt = track.stations.find((s) => s.id === track.lookAt);
    const showNext = !closed && track.caption !== "" && !BARE_STATIONS.has(track.caption);
    const tone: NonNullable<RowLabel["next"]>["tone"] =
      lookAt?.state === "yourMove"
        ? "yourMove"
        : lookAt?.state === "notReached"
          ? "notReached"
          : "inFlight";

    const label: RowLabel = {
      ref: refOf(card, process),
      title: card.title,
      state: card.state,
      ...(showNext ? { next: { text: track.caption, tone } } : {}),
      ...(here(card) ? { here: true } : {}),
      ...(twoTeams ? { team: owners.map((t) => t.name).join(", ") } : {}),
    };
    const row: TimelineRow = {
      id: String(card.id),
      kind: "item",
      label,
      spans: states.spans,
      marks: states.marks,
      dimmed: closed && input.dimCompleted === true,
      expandable: card.pullRequestRefs.length > 0 || card.rows.length > 0,
      ...(updates ? {} : input.pending?.has(card.id) ? { busy: true } : {}),
    };
    entries.push({
      row,
      closed,
      needsYou: showNext && tone === "yourMove",
      state: card.state,
    });
  }

  return {
    iterations,
    axis,
    sections: buildSections(entries, input.folded),
    footer: footerOf(entries.map((e) => Number(e.row.id))),
    state: entries.length ? "ready" : "empty",
  };
}
