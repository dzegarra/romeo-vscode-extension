import type { PullRequestAnswer } from "../answers";
import type { WorkItemCard, MyWorkList, TaskRow } from "../myWork/model";
import { STATE_CHANGE_DATE } from "../myWork/fields";
import type { ProcessModel } from "../process/model";
import { isClosed, stateInfo } from "../process/stateCategory";
import { NO_PULL_REQUEST_FACTS } from "../sidebar/inputs";
import { buildItemTrack, type ItemTrack } from "../track/itemTrack";
import type { Sprint, Team } from "../sprints/model";
import { asleepOf, markAsleep } from "./asleep";
import { axisPosition } from "./axis";
import { hex } from "./color";
import { sprintStatus } from "./sprintShort";
import { codingStartOf, commitTimes, taskSpans } from "./codingStart";
import { PR_ABBREV, refAbbrev } from "../cards/refAbbrev";
import { teamPaint } from "../cards/teamColors";
import { chainOf } from "../cards/workItemCard";
import { NEEDS_YOU_TEXT, prNeedsYou } from "./needsYou";
import { pullRequestPhases } from "./phases";
import { linkTone } from "../team/links";
import type { SectionEntry } from "./sections";
import { stateSpans, taskNotStartedLook, taskTimes } from "./states";
import type { AxisDay, Footer, HoverTrack, RowLabel, SideInfo, TimelineRow } from "./types";
import type { ViewModelInput } from "./viewModel";

// The rows of an item (014 US1, US2), shared by Mine and by the others' sections of the whole
// team (015 US2): the same row, built the same way. `RowMode` is the whole difference: the rows
// of another person are read-only (no button, no alert for the user beyond their CI state), their
// ids are prefixed by the person's, they start collapsed, and they say after the bar what links
// them to the user. No process name is written here (constitution I).

/** How the rows of another person differ from the user's (015 FR-010, TIMELINE-23). */
export interface RowMode {
  readOnly: true;
  /** Prefixed to every row id: the person's rows never collide with the user's. */
  prefix: string;
  /** What links an item to the user, after its bar (links.ts). */
  itemLink?: (card: WorkItemCard) => string | undefined;
  /** What links a PR to the user, after its bar. */
  prLink?: (pr: PullRequestAnswer) => string | undefined;
}

export { hex };

const valuesOf = (tags: readonly string[] | undefined): Pick<TimelineRow, "values"> =>
  tags?.length ? { values: { tags: [...tags] } } : {};

/** The hover's track, cut like the card's: the open PRs, 3 at most, and how many more (FR-004). */
function cutTrack(t: ItemTrack): HoverTrack {
  const open = t.prs.filter((p) => p.status !== "completed");
  return { ...t, prs: open.slice(0, 3), more: Math.max(0, open.length - 3) };
}

/** The branch hint as the "next" line says it: "Branch · no branch yet", "Branch · feature/x". */
const hintLine = (hint: string): string =>
  `Branch · ${/^(No branch yet|Local branch|Branch pushed)$/.test(hint) ? hint.toLowerCase() : hint}`;

export interface Listed {
  card: WorkItemCard;
  teams: { id: string; name: string }[];
  sprint: Sprint;
}

/** The cards in 004's order, open then closed of each sprint (US1-1). */
export function listed(list: MyWorkList, chosen: ReadonlySet<string>): Listed[] {
  return list.groups
    .filter((g) => chosen.has(g.sprint.id))
    .flatMap((group) =>
      [...group.cards.open, ...group.other.open, ...group.cards.closed, ...group.other.closed].map(
        (card) => ({ card, teams: group.teams, sprint: group.sprint }),
      ),
    );
}

export function refOf(card: WorkItemCard, process: ProcessModel): RowLabel["ref"] {
  const type = process.types.find((t) => t.name === card.type);
  const color = hex(stateInfo(process, card.type, card.state)?.color);
  return {
    kind: "item",
    id: card.id,
    type: {
      name: card.type,
      color: hex(type?.color) ?? "#888888",
      icon: type?.icon ?? "",
    },
    state: {
      name: card.state,
      category: card.category,
      ...(color && card.category !== "Unknown" ? { color } : {}),
    },
  };
}

/** The PR state with a capital, for the second part of line 1. */
const prStateText = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const prKeyOf = (repoId: string, id: number): string => `${repoId.toLowerCase()}/${id}`;
export const ms = (iso: string | undefined): number | undefined => {
  const t = Date.parse(iso ?? "");
  return Number.isNaN(t) ? undefined : t;
};
const TONE: Record<"ok" | "warn" | "bad" | "muted", SideInfo["tone"]> = {
  ok: undefined,
  warn: "warn",
  bad: "bad",
  muted: "muted",
};

export interface Children {
  rows: TimelineRow[];
  needsYou: boolean;
  /** Publication of the first PR still alive (ms): the item is in review after it. */
  reviewSince?: number;
}

/** The pull request and task rows of an item: PRs first, then the tasks without a PR (TIMELINE-18). */
export function childrenOf(
  card: WorkItemCard,
  input: ViewModelInput,
  days: readonly AxisDay[],
  mode?: RowMode,
  sprintName?: string,
): Children {
  const { process, now } = input;
  const normal = input.view?.density !== "compact";
  const nowMs = now.getTime();
  const pos = (t: number): number => axisPosition(t, days);
  const text = (id: number, field: string): string | undefined => {
    const v = input.items.get(id)?.fields[field];
    return typeof v === "string" ? v : undefined;
  };
  const tasks = new Map(card.rows.map((t) => [t.id, t]));
  const taskRef = (t: TaskRow): NonNullable<RowLabel["linkedRef"]> => {
    const type = process.types.find((x) => x.name === t.type);
    const color = hex(stateInfo(process, t.type, t.state)?.color);
    return {
      kind: "item",
      id: t.id,
      type: {
        name: t.type,
        color: hex(type?.color) ?? "#888888",
        icon: type?.icon ?? "",
      },
      state: {
        name: t.state,
        category: t.category,
        ...(color && t.category !== "Unknown" ? { color } : {}),
      },
    };
  };
  const taskStart = (t: TaskRow): { activatedAt?: number; closedAt?: number } => {
    const times = taskTimes(input.taskUpdates?.get(t.id), t.type, process, {
      resolvedCountsAsDone: input.resolvedCountsAsDone === true,
    });
    if (times.activatedAt === undefined && t.category !== "Proposed") {
      // No history: the state change date is the best guess.
      const changed = ms(text(t.id, STATE_CHANGE_DATE));
      if (changed !== undefined) times.activatedAt = changed;
    }
    if (t.category === "Completed" && times.closedAt === undefined) {
      const changed = ms(text(t.id, STATE_CHANGE_DATE));
      if (changed !== undefined) times.closedAt = changed;
    }
    return times;
  };

  const rows: TimelineRow[] = [];
  const linked = new Set<number>();
  let needsYou = false;
  let reviewSince: number | undefined;
  const seen = new Set<string>();
  for (const ref of card.pullRequestRefs) {
    const key = prKeyOf(ref.repoId, ref.id);
    if (seen.has(key)) continue;
    seen.add(key);
    const data = input.prData?.get(key);
    const fact =
      input.pullRequests?.linked.status === "known"
        ? (input.pullRequests.linked.value[key] ??
          Object.values(input.pullRequests.linked.value).find(
            (f) => f.repoId.toLowerCase() === ref.repoId.toLowerCase() && f.id === ref.id,
          ))
        : undefined;
    const answer = data?.answer;
    if (answer?.status === "abandoned") continue;
    const ids = data?.workItemIds ?? fact?.workItemIds ?? [];
    const task = ids.map((id) => tasks.get(id)).find((t) => t !== undefined);
    if (task) linked.add(task.id);
    const base = {
      id: `${mode?.prefix ?? ""}p${ref.id}`,
      kind: "pr" as const,
      expandable: false,
      ...(mode ? { readOnly: true } : {}),
      ...valuesOf(task?.tags),
    };
    // Another person's PR that could not be read gives less, silently (constitution II).
    if (!answer && mode) continue;
    if (!answer) {
      rows.push({
        ...base,
        label: {
          ref: { kind: "pr", id: ref.id, prState: "active" },
          title: fact?.title ?? `Pull request ${ref.id}`,
          ...(task ? { subtitle: task.title, linkedRef: taskRef(task) } : {}),
        },
        spans: [],
        marks: [],
        ...(data?.failed ? { error: "History could not be read" } : { busy: true }),
      });
      continue;
    }
    const status = data?.status ?? {
      ci: "unknown" as const,
      conflicts: false,
      changesRequested: false,
    };
    // Others' rows carry no alert for the user beyond the CI state (FR-010).
    const reason = input.meId && !mode ? prNeedsYou(answer, input.meId, status) : undefined;
    if (reason) needsYou = true;
    const created = ms(answer.creationDate) ?? NaN;
    const published = answer.isDraft ? undefined : (ms(fact?.publishedAt) ?? created);
    if (published !== undefined && !Number.isNaN(published))
      reviewSince = Math.min(reviewSince ?? Infinity, published);
    const taskTimesOf = task ? taskStart(task) : {};
    const coding = codingStartOf({
      ...(Number.isNaN(created) ? {} : { prCreated: created }),
      ...(data?.commits ? { firstCommit: commitTimes(data.commits)[0] } : {}),
      ...(taskTimesOf.activatedAt !== undefined ? { taskActivated: taskTimesOf.activatedAt } : {}),
      ...(!task &&
      ms(text(card.id, STATE_CHANGE_DATE)) !== undefined &&
      card.category === "InProgress"
        ? { workItemActivated: ms(text(card.id, STATE_CHANGE_DATE))! }
        : {}),
    });
    const phases = pullRequestPhases(
      {
        id: ref.id,
        status: answer.status,
        created,
        ...(published !== undefined && !Number.isNaN(published) ? { published } : {}),
        ...(ms(answer.closedDate) !== undefined ? { closed: ms(answer.closedDate)! } : {}),
        isDraft: answer.isDraft === true,
        author: answer.createdBy.displayName,
        reviewers: (answer.reviewers ?? []).map((r) => ({
          name: r.displayName,
          isRequired: r.isRequired === true,
          ...(r.isContainer ? { isContainer: true } : {}),
        })),
        conflicts: status.conflicts,
        ...(data?.threads ? { threads: data.threads } : {}),
        ...(data?.iterations ? { iterations: data.iterations } : {}),
        ...(data?.builds ? { builds: data.builds } : {}),
        ...(coding
          ? {
              implementation: {
                at: coding.at,
                approximate: coding.approximate,
              },
            }
          : {}),
        now: nowMs,
      },
      days,
    );
    const prState = answer.status === "completed" ? "merged" : answer.isDraft ? "draft" : "active";
    const link = mode?.prLink?.(answer);
    rows.push({
      ...base,
      label: {
        ref: {
          kind: "pr",
          id: ref.id,
          prState,
          ...(reason ? { needsYou: NEEDS_YOU_TEXT[reason] } : {}),
        },
        title: answer.title,
        ...(task ? { subtitle: task.title, linkedRef: taskRef(task) } : {}),
        // 022 line 1 (normal mode only): type abbreviation, PR badge, sprint, state.
        ...(normal
          ? {
              ...(refAbbrev(task?.type ?? card.type)
                ? { abbrev: refAbbrev(task?.type ?? card.type)! }
                : {}),
              pr: { id: ref.id, abbrev: PR_ABBREV },
              ...(sprintName ? { sprintName } : {}),
              state: prStateText(prState),
            }
          : {}),
      },
      spans: phases.spans,
      marks: phases.marks,
      ...(mode && status.ci === "failed" && answer.status === "active" && !answer.isDraft
        ? // Another person's PR: "CI failed", without details, is the only alert (FR-010).
          { side: { text: "CI failed", tone: "bad" as const } }
        : phases.outcome
          ? {
              side: {
                text: phases.outcome.text,
                ...(TONE[phases.outcome.tone] ? { tone: TONE[phases.outcome.tone] } : {}),
              },
            }
          : {}),
      ...(link ? { linkText: link, linkTone: linkTone(link) } : {}),
      ...(data?.failed
        ? { error: "History could not be read" }
        : mode
          ? data?.loading
            ? { busy: true }
            : {}
          : data?.threads
            ? {}
            : { busy: true }),
    });
  }

  for (const t of card.rows) {
    if (linked.has(t.id) || t.category === "Removed") continue;
    const { activatedAt, closedAt } = taskStart(t);
    const createdAt = ms(text(t.id, "System.CreatedDate"));
    const closed = t.category === "Completed";
    const until = closed ? (closedAt ?? nowMs) : nowMs;
    const row: TimelineRow = {
      id: `${mode?.prefix ?? ""}t${t.id}`,
      kind: "task",
      label: { ref: taskRef(t), title: t.title },
      ...valuesOf(t.tags),
      spans: taskSpans({
        ...(createdAt !== undefined ? { createdAt } : {}),
        ...(activatedAt !== undefined ? { activatedAt } : {}),
        until,
        days,
        notStarted: taskNotStartedLook(process, t.type, t.state),
      }),
      marks:
        closed && closedAt !== undefined
          ? [
              {
                at: pos(closedAt),
                kind: "finish",
                tone: "ok",
                count: 1,
                tooltip: [t.state],
              },
            ]
          : [],
      expandable: false,
      ...(mode ? { readOnly: true } : {}),
      ...(!mode && (t.category === "InProgress" || t.category === "Resolved")
        ? {
            action: {
              kind: "createPr",
              label: "Create pull request",
              key: String(t.id),
            },
          }
        : {}),
    };
    rows.push(row);
  }
  return {
    rows,
    needsYou,
    ...(reviewSince !== undefined ? { reviewSince } : {}),
  };
}

/** What `rowEntries` needs of the timeline being built. */
export interface EntryContext {
  input: ViewModelInput;
  days: readonly AxisDay[];
  /** Every team of the input, for the sprint status of a row. */
  teams: readonly Team[];
  /** The teams whose sprints are drawn: two or more name their team in the label. */
  drawnTeams: readonly Team[];
  /** Two or more iterations are drawn: each row names its sprint. */
  showSprint: boolean;
  /** A linked branch of the card is checked out in this window (Mine only). */
  here: (card: WorkItemCard) => boolean;
}

export interface EntriesResult {
  entries: SectionEntry[];
  sleeping: Footer["asleep"];
}

/** One row per card, each once: what Mine and every other person's section are made of. */
export function rowEntries(
  cards: readonly Listed[],
  ctx: EntryContext,
  mode?: RowMode,
): EntriesResult {
  const { input, days: axisDays } = ctx;
  const { process, now } = input;
  const seen = new Set<number>();
  const entries: SectionEntry[] = [];
  const sleeping: Footer["asleep"] = [];
  for (const { card, teams: owners, sprint } of cards) {
    // 022 FR-018: a Removed item is not drawn (Mine and Whole team).
    if (card.category === "Removed" || seen.has(card.id)) continue;
    seen.add(card.id);
    const w = input.items.get(card.id);
    const text = (field: string): string | undefined => {
      const v = w?.fields[field];
      return typeof v === "string" ? v : undefined;
    };
    const updates = input.updates.get(card.id);
    const kids = childrenOf(card, input, axisDays, mode, sprint.name);
    const states = stateSpans({
      type: card.type,
      state: card.state,
      ...(text(STATE_CHANGE_DATE) ? { stateChangedAt: text(STATE_CHANGE_DATE)! } : {}),
      ...(text("System.CreatedDate") ? { createdAt: text("System.CreatedDate")! } : {}),
      ...(updates ? { updates } : {}),
      model: process,
      resolvedCountsAsDone: input.resolvedCountsAsDone === true,
      days: axisDays,
      now,
      ...(kids.reviewSince !== undefined ? { reviewSince: kids.reviewSince } : {}),
    });

    const closed = isClosed(card.category);
    const asleep = asleepOf({
      afterDays: input.asleepAfterDays ?? input.view?.asleepAfterDays ?? 0,
      inProgress: card.category === "InProgress",
      changedDates: [
        text("System.ChangedDate"),
        ...card.rows.map((t) => {
          const v = input.items.get(t.id)?.fields["System.ChangedDate"];
          return typeof v === "string" ? v : undefined;
        }),
      ],
      now,
      days: axisDays,
    });
    const id = `${mode?.prefix ?? ""}${card.id}`;
    if (asleep)
      sleeping.push({
        id,
        title: card.title,
        days: asleep.days,
        ref: refOf(card, process),
      });
    // The next step is the user's own business: another person's row has none (FR-010).
    const itemTrack = mode
      ? undefined
      : buildItemTrack({
          card,
          pullRequests: input.pullRequests ?? NO_PULL_REQUEST_FACTS,
          branches: input.branches,
          process,
          resolvedCountsAsDone: input.resolvedCountsAsDone === true,
        });
    // The next line: the next step, else the branch hint of a started item with no PR (038 FR-008).
    const next: RowLabel["next"] | undefined =
      itemTrack === undefined || closed
        ? undefined
        : itemTrack.next
          ? {
              text: itemTrack.next.text,
              tone:
                itemTrack.next.yourMove || itemTrack.next.kind === "reopened"
                  ? "yourMove"
                  : "inFlight",
            }
          : itemTrack.hint
            ? { text: hintLine(itemTrack.hint), tone: "notReached" }
            : undefined;
    const showNext = next !== undefined;
    const tone = next?.tone;

    const chain = chainOf(
      card,
      process,
      ctx.drawnTeams.map((t) => t.name),
      owners[0]?.name,
      ctx.input.teamColors,
    );
    const label: RowLabel = {
      ref: refOf(card, process),
      title: card.title,
      state: card.state,
      ...(input.view?.density !== "compact"
        ? {
            ...(refAbbrev(card.type) ? { abbrev: refAbbrev(card.type)! } : {}),
            ...(sprint.name ? { sprintName: sprint.name } : {}),
          }
        : {}),
      hover: {
        ...(card.assignee
          ? {
              assignee: {
                name: card.assignee.displayName,
                ...(card.assignee.personKey ? { personKey: card.assignee.personKey } : {}),
              },
            }
          : {}),
        ...(itemTrack ? { track: cutTrack(itemTrack) } : {}),
        sprint: sprint.name,
        ...(chain ? { chain } : {}),
      },
      ...(next ? { next } : {}),
      ...(!mode && ctx.here(card) ? { here: true } : {}),
      ...(ctx.drawnTeams.length >= 2 ? { team: owners.map((t) => t.name).join(", ") } : {}),
      ...(ctx.drawnTeams.length >= 2 && owners.length === 1 && owners[0]
        ? teamOverrideOf(owners[0].name, ctx.input.teamColors)
        : {}),
      ...(ctx.showSprint
        ? {
            sprint: {
              name: sprint.name,
              ...(sprint.start ? { start: sprint.start } : {}),
              ...(sprint.finish ? { finish: sprint.finish } : {}),
              status: sprintStatus(
                sprint,
                now,
                ctx.teams.some((t) => t.current?.id === sprint.id),
              ),
            },
          }
        : {}),
    };
    const needsYou = !mode && ((showNext && tone === "yourMove") || kids.needsYou);
    // The user's choice, else open when a child needs the user; another person's rows start collapsed.
    const expanded = input.expanded?.get(id) ?? (mode ? false : kids.needsYou);
    const link = mode?.itemLink?.(card);
    const row: TimelineRow = {
      id,
      kind: "item",
      label,
      ...valuesOf(card.tags),
      spans: asleep ? markAsleep(states.spans, asleep.since, asleep.days) : states.spans,
      marks: states.marks,
      expandable: kids.rows.length > 0,
      ...(kids.rows.length ? { expanded } : {}),
      ...(expanded && kids.rows.length ? { children: kids.rows } : {}),
      // Closed: what the search looks into (042/FR-018). Already worked out, so it costs no request.
      ...(!expanded && kids.rows.length
        ? {
            inside: kids.rows.map((r) => ({
              id: r.id,
              label: r.label,
              ...(r.values ? { values: r.values } : {}),
            })),
          }
        : {}),
      ...(updates ? {} : input.pending?.has(card.id) ? { busy: true } : {}),
      ...(mode ? { readOnly: true } : {}),
      ...(link ? { linkText: link, linkTone: linkTone(link) } : {}),
    };
    entries.push({ row, closed, needsYou, state: card.state });
  }
  return { entries, sleeping };
}

const teamOverrideOf = (name: string, palette: ViewModelInput["teamColors"]) => {
  const { override: teamOverride } = teamPaint(name, palette);
  return teamOverride ? { teamOverride } : {};
};
