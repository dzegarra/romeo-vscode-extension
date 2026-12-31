// A move of an Epic or a Feature out of the release shown, and the split of a Feature, planned and not written
// (041/FR-004 to FR-006, FR-009 to FR-013): the steps, the parts, the lines and trees of the dialogs, the warnings
// and a signature. The page and the host run the same plan over the same plain data. No type or state name is
// written here (constitution I). Pure.
import { pathIsUnder, samePath } from "../sprints/paths";
import { teamSprintsInOrder } from "./cadences";
import { dayStamp, nearestDay, type Day } from "./dates";
import { derivedDates, type DerivedItem } from "./derivedDates";
import { teamOfItem, type OwnerTeam } from "./items";
import type { TeamSprint } from "./release";
import {
  partCandidates,
  suggestPart,
  type FamilyItem,
  type PartCandidate,
  type PartSuggestion,
} from "./releaseFamily";
import { dayMonth } from "./releaseTargets";
import type { SyncFields } from "./sync";

/** An open requirement or bug of the plan or the family that may wait for one that moves (FR-010). */
export interface WaitingItem {
  id: number;
  title: string;
  /** The days `[from, to)` of its sprint; none without one. */
  from?: Day;
  to?: Day;
  /** The name of its sprint, as the lines say it. */
  sprint?: string;
  predecessorIds: readonly number[];
}

/** What the dates of a move need (FR-013); absent unless both date fields of 033/FR-001 are set. */
export interface ReleaseDates {
  /** The reference names of the date fields. */
  start: string;
  target: string;
  /** The Feature and Epic types that have both fields. */
  types: readonly string[];
  /** The days of the release `[start, end]`. */
  range: { start: Day; end: Day };
  teams: readonly OwnerTeam[];
  /** Every dated sprint of the planner teams. */
  sprints: readonly TeamSprint[];
  /** The Features and Epics with their stored dates and all their children, and the items around them. */
  items: readonly DerivedItem[];
}

export interface ReleaseFamily {
  /** The Feature or Epic the menu was used on. */
  rootId: number;
  releaseName: string;
  /** The process's own names of the levels (plural). */
  levelNames: { group?: string; card?: string; requirement?: string; task?: string };
  items: readonly FamilyItem[];
  /** Children asked for that did not come back: they block. */
  unreadable?: readonly number[];
  waiting: readonly WaitingItem[];
  dates?: ReleaseDates;
}

export interface ReleaseTarget {
  path: string;
  name: string;
  start?: Day;
  end?: Day;
  candidates: readonly PartCandidate[];
}

/** `copy` holds the title of the new item; `itself` is only for the Epic being moved. */
export type PartChoice = { join: number } | { copy: string } | "itself";

export interface ReleaseChoices {
  target: string;
  parts: Record<number, PartChoice>;
  /** The PBIs and Bugs ticked: given, the plan is a split of the root Feature. */
  ticked?: readonly number[];
}

export type ReleaseStep =
  | {
      kind: "create";
      ref: string;
      type: string;
      from: number;
      parent?: number | string;
      title: string;
    }
  | {
      kind: "move";
      id: number;
      to: string;
      parent?: number | string;
      dates?: SyncFields | "clear";
    }
  | { kind: "dates"; id: number; dates: SyncFields };

export interface PartLine {
  id: number;
  type: string;
  title: string;
  /** None: several are equally good and the lead has to choose. */
  choice?: PartChoice;
  suggestion: PartSuggestion;
  options: readonly PartCandidate[];
  /** The Epic being moved: it can move itself. */
  canMoveItself: boolean;
}

export interface SplitRow {
  id: number;
  type: string;
  title: string;
  /** The state of one that can go, else the state and that it stays. */
  meta: string;
  selectable: boolean;
  ticked: boolean;
  /** Proposed Tasks that follow it. */
  tasks: number;
}

export interface TreeNode {
  /** None for a copy to create. */
  id?: number;
  type: string;
  title: string;
  mark: "stays" | "moves" | "new" | "joins";
  children: TreeNode[];
}

export interface ReleaseLine {
  label: string;
  text: string;
  tone: "plain" | "warn" | "error" | "muted";
}

export type Blocked =
  | "noTarget"
  | "unreadable"
  | "nothingToMove"
  | "nothingTicked"
  | "choosePart"
  | "emptyTitle";

export interface ReleasePlan {
  mode: "move" | "split";
  /** Why it cannot be confirmed; `steps` is then empty. */
  blocked?: Blocked;
  /** In the order they are written (FR-012). */
  steps: ReleaseStep[];
  parts: PartLine[];
  /** The split dialog's tick list. */
  rows: SplitRow[];
  here: TreeNode[];
  there: TreeNode[];
  lines: ReleaseLine[];
  /** `writes`: existing items written; the others count what moves by level. */
  counts: {
    creates: number;
    writes: number;
    group: number;
    card: number;
    requirement: number;
    bug: number;
    task: number;
  };
  /** "Writes 19 items, creates 1 · one group in Changes"; empty while blocked. */
  summary: string;
  /** The title of the group in Changes. */
  groupTitle: string;
  signature: string;
}

type Fate = "moves" | "splits" | "started" | "finished" | "outside";

interface Card {
  item: FamilyItem;
  fate: Fate;
  pbis: FamilyItem[];
  /** The PBIs and Bugs that go to the target. */
  going: FamilyItem[];
}

const isWork = (i: FamilyItem): boolean => i.level === "requirement" || i.level === "bug";
const canGo = (i: FamilyItem): boolean => i.work === "unstarted" && i.inRelease;

function fateOfCard(item: FamilyItem, pbis: FamilyItem[], isRoot: boolean, ticked?: Set<number>) {
  const going = pbis.filter((p) => canGo(p) && (!ticked || ticked.has(p.id)));
  const card = (fate: Fate): Card => ({
    item,
    fate,
    pbis,
    going: fate === "moves" || fate === "splits" ? going : [],
  });
  // The split's Feature has its parts and trees also with nothing ticked yet.
  if (ticked) return card("splits");
  if (item.work === "finished") return card("finished");
  if (pbis.some((p) => p.work === "started")) {
    return card(going.length > 0 ? "splits" : "started");
  }
  if (isRoot && pbis.length > 0 && pbis.every((p) => p.work === "finished")) {
    return card("finished");
  }
  if (!isRoot && !item.inRelease && going.length === 0) return card("outside");
  return card("moves");
}

const lastSegment = (path: string): string => path.slice(path.lastIndexOf("\\") + 1);

/** "1 <type>" or "3 <level name>"; bugs are always counted by their type. */
export function counted(items: readonly FamilyItem[], levelName: string | undefined): string[] {
  const first = items[0];
  if (!first) return [];
  const many = levelName ?? `${first.type}s`;
  return [`${String(items.length)} ${items.length === 1 ? first.type : many}`];
}

const andList = (parts: readonly string[]): string =>
  parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)!}`;

const named = (i: { id: number; title: string }): string => `#${String(i.id)} ${i.title}`;

/** The dates of the sprint of `path` when it is a sprint of the team of every one of the PBIs. */
function targetSprint(
  dates: ReleaseDates,
  path: string,
  pbis: readonly FamilyItem[],
): { start: Day; end: Day } | undefined {
  let found: TeamSprint | undefined;
  for (const pbi of pbis) {
    const field = dates.teams[0]?.field ?? "";
    const team = teamOfItem(dates.teams, { [field]: pbi.teamValue })?.name;
    const sprint = teamSprintsInOrder(dates.sprints.filter((s) => s.team === team)).find(
      (s) => !s.projected && samePath(s.path, path),
    );
    if (!sprint) return undefined;
    found ??= sprint;
  }
  return found;
}

const span = (start: Day | undefined, end: Day | undefined): string =>
  start === undefined || end === undefined
    ? dayMonth(start ?? end)
    : `${dayMonth(start)} – ${dayMonth(end)}`;

/** "3 not started <level name>". */
function notStarted(items: readonly FamilyItem[], levelName: string | undefined): string[] {
  return counted(items, levelName).map((text) => text.replace(" ", " not started "));
}

/** What a change of the derived dates says: the end alone, the start alone, or both. */
function datesText(old: { start?: Day; target?: Day }, start: Day, end: Day): string {
  if (old.start === undefined && old.target === undefined) return `gets ${span(start, end)}`;
  if (old.start === start && old.target !== undefined) {
    return `ends on ${dayMonth(end)} instead of ${dayMonth(old.target)}`;
  }
  if (old.target === end && old.start !== undefined) {
    return `starts on ${dayMonth(start)} instead of ${dayMonth(old.start)}`;
  }
  return `runs ${span(start, end)} instead of ${span(old.start, old.target)}`;
}

export function planRelease(
  family: ReleaseFamily,
  target: ReleaseTarget | undefined,
  choices: ReleaseChoices,
): ReleasePlan {
  const mode = choices.ticked === undefined ? "move" : "split";
  const to = target && samePath(target.path, choices.target) ? target : undefined;
  const ticked = choices.ticked === undefined ? undefined : new Set(choices.ticked);
  const byId = new Map(family.items.map((i) => [i.id, i]));
  const root = byId.get(family.rootId);
  const targetName = to?.name ?? "";
  const groupTitle =
    mode === "move"
      ? `Moved ${root?.title ?? ""} to ${targetName}`
      : `Split ${root?.title ?? ""} into ${targetName}`;
  const counts = { creates: 0, writes: 0, group: 0, card: 0, requirement: 0, bug: 0, task: 0 };
  const plan: ReleasePlan = {
    mode,
    steps: [],
    parts: [],
    rows: [],
    here: [],
    there: [],
    lines: [],
    counts,
    summary: "",
    groupTitle,
    signature: "",
  };
  const blocked = (why: Blocked): ReleasePlan => ({ ...plan, blocked: why });

  if (family.unreadable?.length) return blocked("unreadable");
  const rootIsGroup = root?.level === "group";
  if (
    !root ||
    (root.level !== "card" && !rootIsGroup) ||
    (mode === "split" && rootIsGroup) ||
    root.work === "finished"
  ) {
    return blocked("nothingToMove");
  }

  const pbisOf = (id: number) => family.items.filter((i) => isWork(i) && i.parentId === id);
  const tasksOf = (id: number) =>
    family.items.filter((i) => i.level === "task" && i.parentId === id);
  const followers = (id: number) => tasksOf(id).filter((t) => t.work === "unstarted");
  const cards = (
    rootIsGroup ? family.items.filter((i) => i.level === "card" && i.parentId === root.id) : [root]
  ).map((c) => fateOfCard(c, pbisOf(c.id), c.id === root.id, ticked));
  const acting = cards.filter((c) => c.fate === "moves" || c.fate === "splits");

  if (mode === "split") {
    plan.rows = cards[0]!.pbis.map((p) => {
      const selectable = canGo(p);
      return {
        id: p.id,
        type: p.type,
        title: p.title,
        meta: selectable
          ? p.state
          : `${p.state} · ${p.work === "unstarted" ? "not in the release · " : ""}stays`,
        selectable,
        ticked: selectable && ticked!.has(p.id),
        tasks: followers(p.id).length,
      };
    });
    if (!plan.rows.some((r) => r.selectable)) return blocked("nothingToMove");
    if (!to) return blocked("noTarget");
  } else {
    if ((rootIsGroup ? cards.length > 0 : true) && acting.length === 0) {
      return blocked("nothingToMove");
    }
    if (!to) return blocked("noTarget");
  }

  // The parts (FR-006 to FR-008).
  let unresolved = false;
  let emptyTitle = false;
  const part = (original: FamilyItem, canMoveItself: boolean): PartChoice | undefined => {
    const options = partCandidates(original, to.candidates);
    const suggestion = suggestPart(original, to.candidates);
    const asked = choices.parts[original.id];
    const valid =
      asked === "itself"
        ? canMoveItself
        : asked !== undefined && ("copy" in asked || options.some((o) => o.id === asked.join));
    const choice: PartChoice | undefined = valid
      ? asked
      : suggestion.kind === "one"
        ? { join: suggestion.id }
        : suggestion.kind === "several"
          ? undefined
          : canMoveItself
            ? "itself"
            : { copy: original.title };
    if (choice === undefined) unresolved = true;
    else if (choice !== "itself" && "copy" in choice && !choice.copy.trim()) emptyTitle = true;
    plan.parts.push({
      id: original.id,
      type: original.type,
      title: original.title,
      ...(choice === undefined ? {} : { choice }),
      suggestion,
      options,
      canMoveItself,
    });
    return choice;
  };

  const cardParts = new Map<number, PartChoice | undefined>();
  const splits = cards.filter((c) => c.fate === "splits");
  const parent = !rootIsGroup && root.parentId !== undefined ? byId.get(root.parentId) : undefined;
  const epic = rootIsGroup ? root : parent?.level === "group" ? parent : undefined;
  for (const c of splits) cardParts.set(c.item.id, part(c.item, false));
  // A Feature that joins an existing part needs no part of its Epic. Nor does one whose Epic is not in the release
  // shown, or any under an Epic already in the target or below it: they stay under it (FR-006).
  const epicKept =
    epic !== undefined &&
    ((!rootIsGroup && !epic.inRelease) || pathIsUnder(epic.iteration, to.path, true));
  const needsEpic =
    !epicKept &&
    (rootIsGroup ||
      acting.some((c) => {
        if (c.fate === "moves") return true;
        const chosen = cardParts.get(c.item.id);
        return chosen === undefined || (chosen !== "itself" && "copy" in chosen);
      }));
  const epicPart = epic && needsEpic ? part(epic, rootIsGroup) : undefined;
  // The Epic's row comes first.
  if (epic && needsEpic) plan.parts.unshift(plan.parts.pop()!);

  const creates: ReleaseStep[] = [];
  const copy = (
    original: FamilyItem,
    title: string,
    under: number | string | undefined,
  ): string => {
    const ref = `copy:${String(original.id)}`;
    creates.push({
      kind: "create",
      ref,
      type: original.type,
      from: original.id,
      ...(under === undefined ? {} : { parent: under }),
      title: title.trim(),
    });
    return ref;
  };
  const refOf = (
    original: FamilyItem,
    choice: PartChoice | undefined,
    under: number | string | undefined,
  ): number | string | undefined => {
    if (choice === undefined || choice === "itself") return undefined;
    return "join" in choice ? choice.join : copy(original, choice.copy, under);
  };
  const epicRef = epic ? refOf(epic, epicPart, epic.parentId) : undefined;
  const epicMoves = rootIsGroup && epicPart === "itself";

  const cardRefs = new Map<number, number | string | undefined>();
  for (const c of splits) {
    const under = epicRef ?? c.item.parentId;
    cardRefs.set(c.item.id, refOf(c.item, cardParts.get(c.item.id), under));
  }

  // What moves.
  const movingCards = cards.filter((c) => c.fate === "moves");
  const movers = [...(epicMoves ? [root] : []), ...movingCards.map((c) => c.item)];
  const going = acting.flatMap((c) => c.going);
  const movedIds = new Set([...movers, ...going].map((i) => i.id));
  const moves: Extract<ReleaseStep, { kind: "move" }>[] = [];
  const moverSteps = new Map<number, Extract<ReleaseStep, { kind: "move" }>>();
  for (const item of movers) {
    const under = item.level === "card" ? epicRef : undefined;
    const step: Extract<ReleaseStep, { kind: "move" }> = {
      kind: "move",
      id: item.id,
      to: to.path,
      ...(under === undefined || under === item.parentId ? {} : { parent: under }),
    };
    moves.push(step);
    moverSteps.set(item.id, step);
    counts[item.level === "group" ? "group" : "card"]++;
  }
  const movedTasks: FamilyItem[] = [];
  for (const c of acting) {
    const under = c.fate === "splits" ? cardRefs.get(c.item.id) : undefined;
    for (const pbi of c.going) {
      moves.push({
        kind: "move",
        id: pbi.id,
        to: to.path,
        ...(under === undefined ? {} : { parent: under }),
      });
      for (const task of followers(pbi.id)) {
        if (samePath(task.iteration, to.path)) continue;
        movedTasks.push(task);
        moves.push({ kind: "move", id: task.id, to: to.path });
      }
    }
  }
  counts.bug = going.filter((i) => i.level === "bug").length;
  counts.requirement = going.length - counts.bug;
  counts.task = movedTasks.length;

  // The dates (FR-013).
  const dateSteps: ReleaseStep[] = [];
  const dateLines: ReleaseLine[] = [];
  const dates = family.dates;
  if (dates) {
    const items = new Map(dates.items.map((i) => [i.id, i]));
    const has = (i: { type: string }) => dates.types.includes(i.type);
    const line = (i: FamilyItem, text: string) =>
      dateLines.push({ label: "dates", text: `#${String(i.id)} ${text}`, tone: "plain" });
    for (const item of movers) {
      const stored = items.get(item.id);
      if (!stored || !has(item)) continue;
      const start = nearestDay(stored.start);
      const end = nearestDay(stored.target);
      const own =
        item.level === "group" ? going : (cards.find((c) => c.item.id === item.id)?.going ?? []);
      const sprint = own.length > 0 ? targetSprint(dates, to.path, own) : undefined;
      const step = moverSteps.get(item.id)!;
      if (sprint) {
        if (start === sprint.start && end === sprint.end) continue;
        step.dates = { start: dayStamp(sprint.start), target: dayStamp(sprint.end) };
        line(item, `takes the dates of ${targetName} (${span(sprint.start, sprint.end)})`);
      } else if (stored.start || stored.target) {
        step.dates = "clear";
        line(item, `loses its dates (${span(start, end)})`);
      }
    }

    // What stays gets its derived dates, with the moved items taken out of their parents.
    const left = new Map(
      [...items]
        .filter(([id]) => !movedIds.has(id))
        .map(([id, i]) => [
          id,
          i.childIds ? { ...i, childIds: i.childIds.filter((k) => !movedIds.has(k)) } : i,
        ]),
    );
    const typeFields = new Map(
      dates.types.map((t) => [
        t,
        new Map([
          [dates.start, "dateTime"],
          [dates.target, "dateTime"],
        ]),
      ]),
    );
    const context = {
      items: left,
      range: dates.range,
      setting: { start: dates.start, target: dates.target },
      typeFields,
    };
    const losing = new Set<number>();
    for (const pbi of going) if (pbi.parentId !== undefined) losing.add(pbi.parentId);
    for (const id of [...losing, ...movingCards.map((c) => c.item.id)]) {
      const above = byId.get(id)?.parentId;
      if (above !== undefined) losing.add(above);
    }
    for (const id of losing) {
      const item = byId.get(id);
      if (!item || movedIds.has(id)) continue;
      // An Epic that keeps what moves has work outside the release: its dates are not known (033/FR-002).
      if (epicKept && id === epic.id) continue;
      const derived = derivedDates(id, context);
      if ("leftAlone" in derived) continue;
      const { start, target: end, old } = derived;
      if (old.start === start && old.target === end) continue;
      dateSteps.push({
        kind: "dates",
        id,
        dates: { start: dayStamp(start), target: dayStamp(end) },
      });
      line(item, datesText(old, start, end));
    }
  }

  // The lines (FR-010).
  const { levelNames, releaseName } = family;
  const add = (label: string, text: string, tone: ReleaseLine["tone"] = "plain") =>
    plan.lines.push({ label, text, tone });
  const others = movers.filter((i) => i !== root);
  const movedText = [
    ...(others.length < movers.length ? [`This ${root.type}`] : []),
    ...counted(
      others.filter((i) => i.level === "card"),
      levelNames.card,
    ),
    ...counted(
      going.filter((i) => i.level === "requirement"),
      levelNames.requirement,
    ),
    ...counted(
      going.filter((i) => i.level === "bug"),
      undefined,
    ),
  ];
  if (movedText.length > 0) add("moves", andList(movedText));
  const taskText = andList(notStarted(movedTasks, levelNames.task));
  if (taskText) add("tasks", `${taskText} ${movedTasks.length === 1 ? "goes" : "go"} with them`);
  plan.lines.push(...dateLines);

  if (mode === "move") {
    for (const c of splits) {
      const started = c.pbis.filter((p) => p.work === "started");
      const bugs = c.going.filter((i) => i.level === "bug");
      const work = c.going.filter((i) => i.level === "requirement");
      const goes = andList([
        ...notStarted(work, levelNames.requirement),
        ...(work.length > 0 ? counted(bugs, undefined) : notStarted(bugs, undefined)),
      ]);
      const choice = cardParts.get(c.item.id);
      const joined =
        choice !== undefined && choice !== "itself" && "join" in choice
          ? to.candidates.find((o) => o.id === choice.join)
          : undefined;
      const there = joined ? named(joined) : choice === undefined ? "its part" : "the copy";
      add(
        "split",
        `${named(c.item)} has started work (${started
          .map((p) => `#${String(p.id)} ${p.state}`)
          .join(
            ", ",
          )}): it is split, and its ${goes} ${c.going.length === 1 ? "goes" : "go"} to ${there}`,
        "warn",
      );
    }
    const stayLine = (i: FamilyItem, under: string | undefined, tone: ReleaseLine["tone"]) => {
      const where = lastSegment(i.iteration);
      const tail = under === undefined ? "" : `, under ${under}`;
      const why =
        i.work === "finished"
          ? `is finished: it stays in ${where}`
          : i.work === "started"
            ? `is started: it stays in ${where}`
            : `is not in ${releaseName}: it stays in ${where}`;
      add("stays", `${named(i)} ${why}${tail}`, tone);
    };
    // What stays under an item that moves.
    if (epicMoves) {
      const under = cards.filter((c) => c.fate !== "moves");
      const inRelease = under.filter((c) => c.fate !== "outside");
      if (inRelease.length > 0) {
        const names = inRelease.map((c) =>
          c.fate === "finished" || c.fate === "started"
            ? `${named(c.item)} (${c.fate})`
            : named(c.item),
        );
        add(
          "stays",
          `${andList(names)} ${inRelease.length === 1 ? "stays" : "stay"} in ${releaseName}, under this ${root.type}`,
          "warn",
        );
      }
      for (const c of under) {
        if (c.fate === "outside") stayLine(c.item, `this ${root.type}`, "warn");
      }
    }
    for (const c of movingCards) {
      const under = c.item === root ? `this ${root.type}` : named(c.item);
      for (const p of c.pbis) {
        if (!c.going.includes(p)) stayLine(p, under, "warn");
      }
    }
    // What stays where it is, with its parent. The split line names the started work.
    for (const c of cards) {
      if (c.fate === "moves") continue;
      if (c.fate !== "splits") {
        if (!epicMoves) stayLine(c.item, undefined, "muted");
        continue;
      }
      for (const p of c.pbis) {
        if (!c.going.includes(p) && p.work !== "started") stayLine(p, undefined, "muted");
      }
    }
  }

  const goingIds = new Set(going.map((i) => i.id));
  for (const waiting of family.waiting) {
    if (goingIds.has(waiting.id)) continue;
    for (const id of waiting.predecessorIds.filter((p) => goingIds.has(p))) {
      const moved = named(byId.get(id)!);
      if (to.start === undefined) {
        add(
          "order",
          `${named(waiting)} stays and waits for ${moved}, which moves. ${targetName} has no dates, so the order is unknown`,
          "warn",
        );
      } else if (waiting.to !== undefined && to.start >= waiting.to) {
        const sprint = waiting.sprint === undefined ? "" : ` in ${waiting.sprint}`;
        add(
          "late",
          `${named(waiting)} stays${sprint} and waits for ${moved}, which moves to ${targetName} (from ${dayMonth(to.start)})`,
          "error",
        );
      }
    }
  }

  // The trees: what stays here, and what is there afterwards.
  const node = (i: FamilyItem, mark: TreeNode["mark"], children: TreeNode[] = []): TreeNode => ({
    id: i.id,
    type: i.type,
    title: i.title,
    mark,
    children,
  });
  const partNode = (
    original: FamilyItem,
    choice: PartChoice | undefined,
    children: TreeNode[],
  ): TreeNode | undefined => {
    if (choice === undefined || choice === "itself") return undefined;
    if ("copy" in choice) {
      return { type: original.type, title: choice.copy.trim(), mark: "new", children };
    }
    const found = to.candidates.find((o) => o.id === choice.join)!;
    return { id: found.id, type: found.type, title: found.title, mark: "joins", children };
  };
  const hereCards = cards
    .filter((c) => c.fate !== "moves")
    .map((c) =>
      node(
        c.item,
        "stays",
        c.pbis.filter((p) => !c.going.includes(p)).map((p) => node(p, "stays")),
      ),
    );
  plan.here = epic && !epicMoves ? [node(epic, "stays", hereCards)] : hereCards;
  const thereCards = acting.flatMap((c): TreeNode[] => {
    const children = c.going.map((p) => node(p, "moves"));
    if (c.fate === "moves") return [node(c.item, "moves", children)];
    const made = partNode(c.item, cardParts.get(c.item.id), children);
    return made ? [made] : children;
  });
  const thereEpic = !epic
    ? undefined
    : epicKept
      ? node(epic, "joins", thereCards)
      : epicMoves
        ? undefined
        : partNode(epic, epicPart, thereCards);
  plan.there = epicMoves ? [node(root, "moves", thereCards)] : thereEpic ? [thereEpic] : thereCards;

  if (mode === "split" && going.length === 0) return blocked("nothingTicked");
  if (unresolved) return blocked("choosePart");
  if (emptyTitle) return blocked("emptyTitle");

  // An Epic with no Feature that joins a part has nothing to write.
  if (moves.length === 0) return blocked("nothingToMove");

  plan.steps = [...creates, ...moves, ...dateSteps];
  counts.creates = creates.length;
  counts.writes = moves.length + dateSteps.length;
  const items = (n: number) => `${String(n)} ${n === 1 ? "item" : "items"}`;
  plan.summary =
    mode === "move"
      ? `Writes ${items(counts.writes)}${
          counts.creates ? `, creates ${String(counts.creates)}` : ""
        } · one group in Changes`
      : `Creates ${counts.creates ? items(counts.creates) : "nothing"}, moves ${andList([
          ...counted(
            going.filter((i) => i.level === "requirement"),
            levelNames.requirement,
          ),
          ...counted(
            going.filter((i) => i.level === "bug"),
            undefined,
          ),
          ...counted(movedTasks, levelNames.task),
        ])}`;
  plan.signature = JSON.stringify(plan.steps);
  return plan;
}
