import type {
  CardModel,
  GroupModel,
  MyWorkViewModel,
  ViewStateModel,
} from "../../webview/protocol";
import type { CrumbItem, StateInfo as StateProps, TypeInfo } from "../../webview/components/types";
import type { MarkerProps } from "../../webview/components/Marker/Marker";
import { typeInfo } from "../process/processModel";
import { isClosed } from "../process/stateCategory";
import { stateInfo } from "../process/stateCategory";
import type { Classified, ProcessModel, TeamBacklogModel } from "../process/model";
import { menuLevelOf } from "../menu/target";
import type { SprintCounts, SprintGroup } from "../sprints/model";
import { sprintStatus } from "../sprints/teamSprints";
import type { MyWorkGroup, MyWorkList, WorkItemCard } from "./model";
import { sortCards } from "../sidebar/sort";
import { teamPaint, type TeamPalette } from "../cards/teamColors";

// The sidebar's view model (004 T012, FR-010, FR-013): everything the page draws, as the
// components' props. Names, colours and icons come from the process (002/FR-006); texts here
// are the extension's own (view states, sprint badges, markers).

/** The connection state of 001, as plain data. */
export type ConnectionView =
  | { kind: "loading" | "noProject" }
  | { kind: "signIn" | "patRefused" | "identityNotAccepted" | "offline"; org: string }
  | { kind: "projectNotFound"; org: string; project: string }
  | { kind: "error"; org: string; message: string }
  | { kind: "ready"; connection: { org: string; project: string } };

/** The sprint list state of the store, as plain data. */
export type ListView =
  | { kind: "idle" | "loading" }
  | { kind: "noTeam"; project: string }
  | { kind: "noSprint"; teams: string[] }
  | { kind: "error"; message: string }
  | {
      kind: "ready";
      data: {
        list: MyWorkList;
        groups: SprintGroup[];
        process: ProcessModel;
        loadedAt: number;
        /** Whole-sprint counts by lower-case sprint path (019). */
        sprintCounts?: ReadonlyMap<string, SprintCounts>;
        /** The teams' backlogs: the menu level of each card (017). */
        backlogs?: ReadonlyMap<string, TeamBacklogModel | undefined>;
      };
      stale?: { since: number; message: string };
    };

export interface ViewModelInput {
  connection: ConnectionView;
  list: ListView;
  /** Today as `YYYY-MM-DD`, local (003 Edge Cases). */
  today: string;
  /** Epoch ms until which Azure DevOps asked to wait, when throttled (006 story 2). */
  throttledUntil?: number;
  /** Formats an epoch time as the user's clock time ("14:32"). */
  clock: (ms: number) => string;
  /** `romeo-azdo.cards.priorityField`: the field shown as the priority; empty: off (018 FR-012, 019 FR-001). */
  priorityField?: string;
  /** The team palette (followed teams distinct, plus `romeo-azdo.teams.colors`): the lane colour of a team (031). */
  teamColors?: TeamPalette;
  /**
   * False until the first check after a load from the saved copy ends (036/FR-016): what could be
   * stale (waiting lists) is left out. Default true.
   */
  settled?: boolean;
  /** `romeo-azdo.cards.ungrouped`: every card in one list, as if of one sprint, with no sprint card. */
  ungrouped?: boolean;
}

/** The list without the facts a stale copy could get wrong: the waiting lists (constitution II). */
export function withoutStaleFacts(list: ListView): ListView {
  if (list.kind !== "ready") return list;
  const quiet = (c: WorkItemCard): WorkItemCard =>
    c.waitingFor.length || c.waitingUnknown || c.waitingOn.length
      ? { ...c, waitingFor: [], waitingOn: [], waitingUnknown: 0 }
      : c;
  const groups = list.data.list.groups.map((g) => ({
    ...g,
    cards: { open: g.cards.open.map(quiet), closed: g.cards.closed.map(quiet) },
    other: { open: g.other.open.map(quiet), closed: g.other.closed.map(quiet) },
  }));
  return { ...list, data: { ...list.data, list: { ...list.data.list, groups } } };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "16 Nov". */
export const day = (d: string) =>
  `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1] ?? ""}`;

/** "9–20 Nov", "28 Oct–8 Nov", "29 Dec 2026–9 Jan 2027". */
export function dateRange(start: string, finish: string): string {
  if (start.slice(0, 4) !== finish.slice(0, 4))
    return `${day(start)} ${start.slice(0, 4)}–${day(finish)} ${finish.slice(0, 4)}`;
  if (start.slice(5, 7) === finish.slice(5, 7))
    return `${Number(start.slice(8, 10))}–${day(finish)}`;
  return `${day(start)}–${day(finish)}`;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dayFull = (d: string) => `${WEEKDAYS[new Date(`${d}T00:00:00Z`).getUTCDay()]} ${day(d)}`;

/** "Mon 11 Nov – Fri 24 Nov 2026": the badge tooltip (031). */
export function datesFull(start: string, finish: string): string {
  return `${dayFull(start)} – ${dayFull(finish)} ${finish.slice(0, 4)}`;
}

const hex = (c: string | undefined): string | undefined =>
  c ? (c.startsWith("#") ? c : `#${c}`) : undefined;

export function typeOf(process: ProcessModel, name: string): TypeInfo {
  const t = typeInfo(process, name);
  return { name, color: hex(t?.color) ?? "#888888", icon: t?.icon ?? "" };
}

export function stateOf(
  process: ProcessModel,
  type: string,
  state: string,
  category: Classified,
): StateProps {
  const color = hex(stateInfo(process, type, state)?.color);
  return { name: state, category, ...(color && category !== "Unknown" ? { color } : {}) };
}

function markers(card: WorkItemCard): MarkerProps[] {
  const out: MarkerProps[] = [];
  if (card.notAssignedToMe)
    out.push({ kind: "notAssigned", assignee: card.assignee?.displayName || "nobody" });
  if (card.waitingFor.length || card.waitingUnknown)
    out.push({
      kind: "waiting",
      ids: card.waitingFor,
      ...(card.waitingUnknown ? { unreadable: card.waitingUnknown } : {}),
    });
  if (card.duplicateOf !== undefined) out.push({ kind: "duplicateOf", ids: [card.duplicateOf] });
  if (card.duplicates.length) out.push({ kind: "hasDuplicates", ids: card.duplicates });
  if (card.boardMarker) {
    const m = card.boardMarker;
    out.push({
      kind: "notOnBoard",
      text: `On no sprint board: ${m.teams.join(", ")} did not select ${m.sprint}`,
    });
  }
  return out;
}

/** The backlog of a group's first team that has one (the team the menu levels are read from). */
export function teamOfGroup(
  group: MyWorkGroup,
  backlogs: ReadonlyMap<string, TeamBacklogModel | undefined> | undefined,
): TeamBacklogModel | undefined {
  for (const t of group.teams) {
    const b = backlogs?.get(t.id);
    if (b) return b;
  }
  return undefined;
}

export function cardModel(
  card: WorkItemCard,
  process: ProcessModel,
  team?: TeamBacklogModel,
): CardModel {
  const crumbs: CrumbItem[] = card.breadcrumb.map((c) => ({
    id: c.id,
    type: typeOf(process, c.type),
    title: c.title,
  }));
  const ms = markers(card);
  return {
    id: card.id,
    title: card.title,
    type: typeOf(process, card.type),
    menuLevel: menuLevelOf(team, card.type),
    state: stateOf(process, card.type, card.state, card.category),
    ...(card.notAssignedToMe && card.assignee
      ? {
          assignee: card.assignee.displayName,
          ...(card.assignee.personKey ? { personKey: card.assignee.personKey } : {}),
        }
      : {}),
    ...(crumbs.length ? { breadcrumb: crumbs } : {}),
    ...(card.rows.length
      ? {
          tasks: card.rows.map((r) => ({
            id: r.id,
            title: r.title,
            type: typeOf(process, r.type),
            menuLevel: menuLevelOf(team, r.type),
            state: stateOf(process, r.type, r.state, r.category),
            depth: r.depth,
            ...(r.mine
              ? { assignee: "You" }
              : r.assignee
                ? {
                    assignee: r.assignee.displayName,
                    ...(r.assignee.personKey ? { personKey: r.assignee.personKey } : {}),
                  }
                : {}),
          })),
        }
      : {}),
    ...(ms.length ? { markers: ms } : {}),
    ...(card.waitingOn.length
      ? {
          predecessors: card.waitingOn.map((w) => ({
            id: w.id,
            title: w.title,
            state: stateOf(process, card.type, w.state, w.category),
          })),
        }
      : {}),
    ...(card.rev !== undefined ? { rev: card.rev } : {}),
    ...(card.devLinkCount ? { devLinkCount: card.devLinkCount } : {}),
  };
}

/**
 * The open cards of a sprint in the order of 019 FR-001: category, the state's place in its type's
 * process, the priority field of the setting, then the backlog order (`sort.ts`).
 */
function ordered(
  cards: readonly WorkItemCard[],
  process: ProcessModel,
  team?: TeamBacklogModel,
  priorityField?: string,
): CardModel[] {
  return sortCards(cards, process, priorityField).map((c) => cardModel(c, process, team));
}

function sprintHeader(
  g: MyWorkGroup,
  sg: SprintGroup | undefined,
  today: string,
  palette?: TeamPalette,
): GroupModel["header"] {
  const all = [...g.cards.open, ...g.cards.closed];
  const team = sg?.teams[0];
  const status = team ? sprintStatus(g.sprint, team, today) : { kind: "noDates" as const };
  let badge: string;
  let tone: "accent" | "neutral" = "neutral";
  let lane: NonNullable<GroupModel["header"]["status"]>;
  switch (status.kind) {
    case "running":
      badge = status.daysLeft <= 1 ? "Last day" : `${status.daysLeft} days left`;
      tone = "accent";
      lane = "running";
      break;
    case "ended":
      badge = `Ended ${day(status.ended)}`;
      lane = "ended";
      break;
    case "notStarted":
      badge = `Starts ${day(status.start)}`;
      lane = "upcoming";
      break;
    case "noDates":
      badge = "No dates";
      lane = "noDates";
      break;
  }
  const range = g.sprint.start && g.sprint.finish ? [g.sprint.start, g.sprint.finish] : undefined;
  return {
    title: g.sprint.name,
    badge,
    badgeTone: tone,
    teams: g.teams.map((t) => {
      const { colour, override } = teamPaint(t.name, palette);
      return { name: t.name, colour, ...(override ? { override } : {}) };
    }),
    status: lane,
    ...(range
      ? { dates: dateRange(range[0]!, range[1]!), datesFull: datesFull(range[0]!, range[1]!) }
      : {}),
    done: all.filter((c) => isClosed(c.category)).length,
    inProgress: all.filter((c) => c.category === "InProgress" || c.category === "Resolved").length,
    total: all.length,
  };
}

function groups(
  list: MyWorkList,
  sprintGroups: readonly SprintGroup[],
  process: ProcessModel,
  today: string,
  backlogs?: ReadonlyMap<string, TeamBacklogModel | undefined>,
  priorityField?: string,
  palette?: TeamPalette,
): GroupModel[] {
  const out: GroupModel[] = [];
  for (const g of list.groups) {
    const team = teamOfGroup(g, backlogs);
    const sg = sprintGroups.find(
      (x) => x.sprint.path.toLowerCase() === g.sprint.path.toLowerCase(),
    );
    out.push({
      key: `sprint:${g.sprint.path.toLowerCase()}`,
      header: sprintHeader(g, sg, today, palette),
      cards: ordered(g.cards.open, process, team, priorityField),
      closed: g.cards.closed.map((c) => cardModel(c, process, team)),
    });
    const other = [...g.other.open, ...g.other.closed];
    if (other.length)
      out.push({
        key: `other:${g.sprint.path.toLowerCase()}`,
        header: {
          title: "Other items",
          variant: "other",
          subtitle: `${g.sprint.name} · on no backlog of your teams`,
          total: other.length,
        },
        cards: ordered(g.other.open, process, team, priorityField),
        closed: g.other.closed.map((c) => cardModel(c, process, team)),
      });
  }
  return out;
}

/** The key of the one group of an ungrouped list (`romeo-azdo.cards.ungrouped`). */
export const UNGROUPED_KEY = "all";

/** Every card of every sprint in one group, ordered as the cards of one sprint (no header drawn). */
function oneGroup(
  list: MyWorkList,
  process: ProcessModel,
  backlogs?: ReadonlyMap<string, TeamBacklogModel | undefined>,
  priorityField?: string,
): GroupModel[] {
  const teamOf = new Map<number, TeamBacklogModel | undefined>();
  const open: WorkItemCard[] = [];
  const closed: CardModel[] = [];
  for (const g of list.groups) {
    const team = teamOfGroup(g, backlogs);
    for (const c of [...g.cards.open, ...g.other.open]) {
      teamOf.set(c.id, team);
      open.push(c);
    }
    for (const c of [...g.cards.closed, ...g.other.closed])
      closed.push(cardModel(c, process, team));
  }
  if (open.length + closed.length === 0) return [];
  const cards = sortCards(open, process, priorityField).map((c) =>
    cardModel(c, process, teamOf.get(c.id)),
  );
  const total = open.length + closed.length;
  return [{ key: UNGROUPED_KEY, header: { title: "All", total }, cards, closed }];
}

// prettier-ignore
function connectionState(c: Exclude<ConnectionView, { kind: "ready" }>): ViewStateModel {
  switch (c.kind) {
    case "loading":
      return { kind: "loading" };
    case "noProject":
      return { kind: "noProject", title: "Choose a project", text: "This window has no Azure DevOps project yet. Pick one, or set it in the settings.", actions: [{ label: "Choose project…", variant: "primary", command: "romeo-azdo.chooseProject" }, { label: "Open settings", variant: "secondary", command: "romeo-azdo.openSettings" }] };
    case "signIn":
      return { kind: "signIn", title: "Sign in to Azure DevOps", text: `Use your Microsoft account to see your sprint work in ${c.org}.`, actions: [{ label: "Sign in", variant: "primary", command: "romeo-azdo.signIn" }, { label: "Use a personal access token", variant: "ghost", command: "romeo-azdo.usePat" }], hint: "Background refreshes never open a sign-in window." };
    case "patRefused":
      return { kind: "patRefused", title: "Your access token was refused", text: `Azure DevOps refused the personal access token for ${c.org}, or it has expired.`, actions: [{ label: "Replace the token…", variant: "primary", command: "romeo-azdo.usePat" }, { label: "Remove the token", variant: "secondary", command: "romeo-azdo.removePat" }] };
    case "identityNotAccepted":
      return { kind: "identityNotAccepted", title: `${c.org} doesn't know this account yet`, text: "Open the organization once in a browser and sign in with the same account, then refresh.", actions: [{ label: `Open ${c.org}`, variant: "primary", command: "romeo-azdo.openOrganization" }, { label: "Refresh", variant: "secondary", command: "romeo-azdo.refresh" }, { label: "Use a personal access token", variant: "ghost", command: "romeo-azdo.usePat" }] };
    case "projectNotFound":
      return { kind: "projectNotFound", title: "Project not found", text: `“${c.project}” isn't in ${c.org}, or this account can't read it.`, actions: [{ label: "Choose project…", variant: "primary", command: "romeo-azdo.chooseProject" }] };
    case "offline":
      return { kind: "offline", title: "You're offline", text: "Azure DevOps can't be reached. Trying again every minute.", actions: [{ label: "Retry now", variant: "secondary", command: "romeo-azdo.refresh" }] };
    case "error":
      return { kind: "error", title: "Something went wrong", text: `${c.message} The next refresh tries again.`, actions: [{ label: "Retry", variant: "secondary", command: "romeo-azdo.refresh" }] };
  }
}

export function buildViewModel(raw: ViewModelInput): MyWorkViewModel {
  const input = raw.settled === false ? { ...raw, list: withoutStaleFacts(raw.list) } : raw;
  const { connection, list } = input;
  if (connection.kind !== "ready") return { viewState: connectionState(connection), groups: [] };
  const base = `https://dev.azure.com/${encodeURIComponent(connection.connection.org)}/${encodeURIComponent(connection.connection.project)}/_workitems/edit/`;
  const throttled =
    input.throttledUntil !== undefined
      ? {
          kind: "throttled" as const,
          title: "Azure DevOps asked to slow down",
          text: `Refreshing again at ${input.clock(input.throttledUntil)}.`,
        }
      : undefined;
  switch (list.kind) {
    case "idle":
    case "loading":
      return { viewState: { kind: "loading" }, groups: [], itemUrl: base };
    case "noTeam":
      return {
        viewState: {
          kind: "noTeam",
          title: "Pick the teams you work with",
          text: `You aren't a member of any team in ${list.project}. Follow the teams whose sprints you want here.`,
          actions: [
            { label: "Choose teams…", variant: "primary", command: "romeo-azdo.chooseTeams" },
          ],
        },
        groups: [],
        itemUrl: base,
      };
    case "noSprint":
      return {
        viewState: {
          kind: "noSprint",
          title: "No sprint running",
          text: `None of the teams you follow has a current sprint: ${list.teams.join(", ")}.`,
          actions: [
            { label: "Choose teams…", variant: "secondary", command: "romeo-azdo.chooseTeams" },
          ],
          hint: "Sprints are set per team in Azure DevOps.",
        },
        groups: [],
        itemUrl: base,
      };
    case "error":
      return {
        viewState: {
          kind: "error",
          title: "Something went wrong",
          text: `${list.message} The next refresh tries again.`,
          actions: [{ label: "Retry", variant: "secondary", command: "romeo-azdo.refresh" }],
        },
        groups: [],
        itemUrl: base,
      };
    case "ready": {
      const stale = list.stale
        ? {
            kind: "stale" as const,
            title: "Not up to date",
            text: `Last refreshed ${input.clock(list.data.loadedAt)}. Trying again.`,
            actionLabel: "Retry",
            command: "romeo-azdo.refresh",
          }
        : undefined;
      const banner = throttled ?? stale;
      return {
        ...(banner ? { banner } : {}),
        ...(input.settled === false ? { settled: false as const } : {}),
        groups: input.ungrouped
          ? oneGroup(list.data.list, list.data.process, list.data.backlogs, input.priorityField)
          : groups(
              list.data.list,
              list.data.groups,
              list.data.process,
              input.today,
              list.data.backlogs,
              input.priorityField,
              input.teamColors,
            ),
        itemUrl: base,
      };
    }
  }
}
