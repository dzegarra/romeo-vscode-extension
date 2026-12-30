// Creating the projected sprints of a cadence (040): the iterations each one needs, their names and dates,
// the checks of the dialog and the plan of the writes. No team or sprint name is assumed beyond a final
// number (constitution I). Pure.
import { monthDay, rangeText } from "../board/dateText";
import { samePath } from "../sprints/paths";
import { nextLabel, type Cadence, type CadenceSprint } from "./cadences";
import { dayToIso, weekdayOf, workingDaysBetween, type Day } from "./dates";

/** One iteration of a sprint: beside `after`, the last sprint it follows, for the teams that share it. */
export type IterationDraft = { name: string; parent: string; teams: string[]; after: string };

/** A projected sprint of the cadence; a date is absent while its field is empty. */
export type SprintDraft = { start?: Day; end?: Day; iterations: IterationDraft[] };

/** An iteration under the parent of one of the last sprints. */
export interface SiblingIteration {
  parent: string;
  name: string;
  id: string;
  start?: Day;
  end?: Day;
}

export interface UsualWeekdays {
  /** 0 Sunday … 6 Saturday. */
  start?: number;
  end?: number;
}

/** A created sprint that lies between two sprints of the dialog. */
export type SprintBefore = { label: string; start: Day; end: Day; teams: string[] };

/** What the checks need besides the drafts. */
export type SprintContext = {
  siblings: SiblingIteration[];
  usual: UsualWeekdays;
  /** End of the created sprint before the first draft. */
  previousEnd: Day;
  /** That sprint's name. */
  previousLabel: string;
  /** By draft, for one after the first with a created sprint since the draft before it. */
  previous?: Record<number, SprintBefore>;
  /** Per draft, the projected sprint's name in the cadence; empty when there is no number to raise. */
  labels: string[];
  /** The teams' other sprints: not the cadence's own up to the one before the first draft. */
  others: { team: string; label: string; start: Day; end: Day }[];
  workingDays: string[];
};

export interface SprintIssue {
  field: "start" | "end" | "name";
  /** Index in the draft's iterations, for a name. */
  iteration?: number;
  text: string;
}

export interface SprintCheck {
  /** Never block. */
  warnings: SprintIssue[];
  blocks: SprintIssue[];
  /** Per iteration: it exists with the draft's name and dates, so it is only added to the teams. */
  exists: boolean[];
}

export type SprintStep =
  | { kind: "create"; name: string; parent: string; path: string; start: Day; end: Day }
  /** `id` is set when the iteration exists; else it is the one the `create` step of `path` answers. */
  | {
      kind: "add";
      team: string;
      name: string;
      path: string;
      start: Day;
      end: Day;
      id?: string;
    };

export interface SprintPlan {
  title: string;
  steps: SprintStep[];
  refusal?: string;
}

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const weekdayName = (day: Day): string => WEEKDAYS[weekdayOf(day)] ?? "";

const mostCommon = (values: readonly number[]): number | undefined => {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
};

/** The weekdays most of the cadence's created sprints start and end on. */
export function usualWeekdays(sprints: readonly CadenceSprint[]): UsualWeekdays {
  const created = sprints.filter((s) => !s.projected);
  const start = mostCommon(created.map((s) => weekdayOf(s.start)));
  const end = mostCommon(created.map((s) => weekdayOf(s.end)));
  return { ...(start === undefined ? {} : { start }), ...(end === undefined ? {} : { end }) };
}

const parentOf = (path: string): string => path.slice(0, path.lastIndexOf("\\"));

const sameName = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** The iteration already under the draft's parent with its name (any letter case). */
export function existingIteration(
  iteration: Pick<IterationDraft, "name" | "parent">,
  siblings: readonly SiblingIteration[],
): SiblingIteration | undefined {
  return siblings.find(
    (s) => samePath(s.parent, iteration.parent) && sameName(s.name, iteration.name),
  );
}

/** The created sprint a new one follows: it takes its name, parent and teams. */
export interface SprintAnchor {
  after: CadenceSprint;
  /** How many sprints on from `after` the new one is; over 1 when it skips projected ones. */
  steps: number;
}

/** What a dialog can create: projected sprints, and those that follow the last, up to the next created one. */
export interface SprintRun {
  /** The created sprint before the first one. */
  after: CadenceSprint;
  sprints: CadenceSprint[];
  /** Per sprint. */
  anchors: SprintAnchor[];
}

/**
 * The run from the projected sprints that start on `from` (one, or those a move needs, which may not be
 * adjacent), or undefined when the cadence has none on one of them.
 */
export function sprintRun(cadence: Cadence, from: Day | readonly Day[]): SprintRun | undefined {
  const all = cadence.sprints;
  const starts = typeof from === "number" ? [from] : [...from].sort((a, b) => a - b);
  const wanted = starts.map((start) => all.findIndex((s) => s.projected && s.start === start));
  const last = wanted.at(-1);
  if (last === undefined || wanted.some((i) => i < 0)) return undefined;
  const next = all.findIndex((s, i) => i > last && !s.projected);
  for (let i = last + 1; i < (next < 0 ? all.length : next); i++) wanted.push(i);
  const sprints: CadenceSprint[] = [];
  const anchors: SprintAnchor[] = [];
  for (const i of wanted) {
    let before = i - 1;
    while (all[before]?.projected) before--;
    const after = all[before];
    if (!after) return undefined;
    sprints.push(all[i] as CadenceSprint);
    anchors.push({ after, steps: i - before });
  }
  return { after: (anchors[0] as SprintAnchor).after, sprints, anchors };
}

/**
 * One draft per sprint of the run. Teams that share the created sprint before it share the new iteration.
 * A sprint whose suggested name exists with dates starts with those dates.
 */
export function sprintDrafts(run: SprintRun, siblings: readonly SiblingIteration[]): SprintDraft[] {
  return run.sprints.map((sprint, k) => {
    const { after, steps } = run.anchors[k] as SprintAnchor;
    const groups = new Map<string, { name: string; path: string; teams: string[] }>();
    for (const m of after.members) {
      const key = m.path.toLowerCase();
      const group = groups.get(key) ?? { name: m.name.trim(), path: m.path, teams: [] };
      group.teams.push(m.team);
      groups.set(key, group);
    }
    const iterations = [...groups.values()].map((g): IterationDraft => ({
      name: nextLabel(g.name, steps),
      parent: parentOf(g.path),
      teams: [...g.teams],
      after: g.path,
    }));
    const dated = iterations
      .map((i) => existingIteration(i, siblings))
      .find((s) => s?.start !== undefined && s.end !== undefined);
    return {
      start: dated?.start ?? sprint.start,
      end: dated?.end ?? sprint.end,
      iterations,
    };
  });
}

// API-TEAM-24 (c). Of the reserved names only CON was checked; the other device names are assumed.
const BAD_CHARACTERS = /[\\/:*?"<>|#$&+%]/;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const MAX_NAME = 255;

function nameProblem(name: string): string | undefined {
  if (!name) return "Type a name.";
  const bad = BAD_CHARACTERS.exec(name)?.[0];
  if (bad) return `A name cannot have a “${bad}”.`;
  if (RESERVED.test(name)) return `“${name}” is a reserved name.`;
  if (name.length > MAX_NAME) return `A name has at most ${String(MAX_NAME)} characters.`;
  return undefined;
}

const nameKey = (i: IterationDraft): string => `${i.parent}\\${i.name.trim()}`.toLowerCase();

const plural = (count: number, word: string): string =>
  `${String(count)} ${word}${count === 1 ? "" : "s"}`;

/** The nearest day to `day` on the weekday. */
function nearest(day: Day, weekday: number): Day {
  const ahead = (weekday - weekdayOf(day) + 7) % 7;
  return day + (ahead > 3 ? ahead - 7 : ahead);
}

function weekdayWarnings(draft: SprintDraft, context: SprintContext): SprintIssue[] {
  const out: SprintIssue[] = [];
  for (const [field, verb] of [
    ["start", "Starts"],
    ["end", "Ends"],
  ] as const) {
    const day = draft[field];
    const usual = context.usual[field];
    if (day === undefined || usual === undefined || weekdayOf(day) === usual) continue;
    out.push({
      field,
      text: `${verb} on a ${weekdayName(day)}. Most sprints of this release ${field} on a ${
        WEEKDAYS[usual] ?? ""
      }: the nearest is ${monthDay(nearest(day, usual))}.`,
    });
  }
  return out;
}

/** The working days of `[from, to]`, first and last, or undefined when there is none. */
function workingSpan(
  from: Day,
  to: Day,
  workingDays: readonly string[],
): { count: number; first: Day; last: Day } | undefined {
  const count = workingDaysBetween(from, to, workingDays);
  if (count === 0) return undefined;
  let first = from;
  while (workingDaysBetween(first, first, workingDays) === 0) first++;
  let last = to;
  while (workingDaysBetween(last, last, workingDays) === 0) last--;
  return { count, first, last };
}

function neighbourWarnings(
  draft: SprintDraft,
  context: SprintContext,
  previous: { end: Day | undefined; label: string; start?: Day; teams?: string[] },
): SprintIssue[] {
  const out: SprintIssue[] = [];
  const { start, end } = draft;
  const label = previous.label || "the previous sprint";
  if (start !== undefined && previous.end !== undefined) {
    const between = workingSpan(previous.end + 1, start - 1, context.workingDays);
    if (start <= previous.end) {
      out.push({
        field: "start",
        text: `Overlaps ${label}, which ends on ${monthDay(previous.end)}.`,
      });
    } else if (between) {
      const { count, first, last } = between;
      const days = first === last ? monthDay(first) : rangeText(first, last);
      out.push({
        field: "start",
        text: `${plural(count, "working day")} (${days}) ${
          count === 1 ? "is" : "are"
        } between ${label} and this sprint.`,
      });
    }
  }
  if (start === undefined || end === undefined || end < start) return out;
  for (const other of context.others) {
    if (start > other.end || end < other.start) continue;
    // The created sprint compared with above is not named twice.
    if (
      previous.teams?.includes(other.team) &&
      other.start === previous.start &&
      other.end === previous.end
    )
      continue;
    out.push({
      field: other.start <= start ? "start" : "end",
      text: `${other.team} already has ${other.label} on ${rangeText(other.start, other.end)}.`,
    });
  }
  return out;
}

/** The end of a draft whose dates make sense: what the next one is compared with. */
const endOf = (draft: SprintDraft | undefined): Day | undefined =>
  draft?.start !== undefined && draft.end !== undefined && draft.end < draft.start
    ? undefined
    : draft?.end;

/** The warnings and blocks of each sprint of the dialog, each against the one before it. */
export function checkSprints(
  drafts: readonly SprintDraft[],
  context: SprintContext,
): SprintCheck[] {
  /** The names already used: the second one on is the one to correct. */
  const used = new Set<string>();
  return drafts.map((draft, index) => {
    const blocks: SprintIssue[] = [];
    const { start, end } = draft;
    if (start === undefined) blocks.push({ field: "start", text: "Type a date." });
    if (end === undefined) blocks.push({ field: "end", text: "Type a date." });
    if (start !== undefined && end !== undefined && end < start) {
      blocks.push({ field: "end", text: "The end is before the start." });
    }
    const exists = draft.iterations.map((iteration, i) => {
      const name = iteration.name.trim();
      const block = (text: string): false => {
        blocks.push({ field: "name", iteration: i, text });
        return false;
      };
      const problem = nameProblem(name);
      if (problem) return block(problem);
      if (used.has(nameKey(iteration))) {
        const parent = iteration.parent.slice(iteration.parent.lastIndexOf("\\") + 1);
        return block(`Two iterations have this name in ${parent}.`);
      }
      used.add(nameKey(iteration));
      const there = existingIteration(iteration, context.siblings);
      if (!there) return false;
      if (there.start === undefined || there.end === undefined) {
        return block(`${there.name} exists with no dates. Use another name.`);
      }
      // A missing date is its own block.
      if (start === undefined || end === undefined) return false;
      if (there.start === start && there.end === end) return true;
      return block(
        `${there.name} exists with other dates, ${rangeText(there.start, there.end)}. Use those dates or another name.`,
      );
    });
    const previous =
      context.previous?.[index] ??
      (index === 0
        ? { end: context.previousEnd, label: context.previousLabel }
        : { end: endOf(drafts[index - 1]), label: context.labels[index - 1] ?? "" });
    return {
      warnings: [
        ...weekdayWarnings(draft, context),
        ...neighbourWarnings(draft, context, previous),
      ],
      blocks,
      exists,
    };
  });
}

/** What "Create" will do, or how many fields wait, for the footer of the dialog. */
export function sprintSummary(drafts: readonly SprintDraft[], context: SprintContext): string {
  const checks = checkSprints(drafts, context);
  const blocked = checks.reduce((n, c) => n + c.blocks.length, 0);
  if (blocked > 0) return `${plural(blocked, "field")} to correct`;
  const iterations = drafts.flatMap((d) => d.iterations);
  const found = checks.flatMap((c) => c.exists).filter(Boolean).length;
  const created = iterations.length - found;
  const teams = plural(new Set(iterations.flatMap((i) => i.teams)).size, "team");
  const exist = found === 1 ? "exists" : "exist";
  if (created === 0) return `Adds ${plural(found, "iteration")} that ${exist} to ${teams}`;
  const creates = `Creates ${plural(created, "iteration")}`;
  if (found > 0) return `${creates}, adds ${String(found)} that ${exist}, for ${teams}`;
  return `${creates} and adds ${created === 1 ? "it" : "them"} to ${teams}`;
}

export const listed = (names: readonly string[]): string =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`;

/** The name of the dialog, from the names of the sprints shown; numbered only when one has none. */
export function dialogTitle(labels: readonly string[]): string {
  if (labels.length > 0 && labels.every(Boolean)) return `Create ${listed(labels)}`;
  return labels.length > 1
    ? `Create the next ${String(labels.length)} sprints`
    : "Create the next sprint";
}

/** The heading of the sprint at `index` of `count` shown. */
export function sprintHeading(context: SprintContext, index: number, count: number): string {
  const labels = context.labels.slice(0, count);
  if (labels.every(Boolean) && labels[index]) return labels[index];
  return count > 1 ? `New sprint ${String(index + 1)}` : "New sprint";
}

/**
 * The writes of "Create": per sprint, each iteration is created (unless it exists) and then added to its
 * teams. Nothing is planned when a check blocks. One title for the group in Changes.
 */
export function planSprints(drafts: readonly SprintDraft[], context: SprintContext): SprintPlan {
  const iterations = drafts.flatMap((d) => d.iterations);
  const names = [...new Set(iterations.map((i) => i.name.trim()))];
  const teams = new Set(iterations.flatMap((i) => i.teams)).size;
  const title = `Created ${listed(names)} for ${plural(teams, "team")}`;
  if (drafts.length === 0) return { title, steps: [], refusal: "No sprint to create." };
  const blocked = checkSprints(drafts, context).flatMap((c) => c.blocks)[0];
  if (blocked) return { title, steps: [], refusal: blocked.text };
  const steps = drafts.flatMap(({ start, end, iterations: own }): SprintStep[] => {
    // A missing date blocks above; this narrows the type.
    if (start === undefined || end === undefined) return [];
    return own.flatMap((iteration): SprintStep[] => {
      const there = existingIteration(iteration, context.siblings);
      const name = there?.name ?? iteration.name.trim();
      const { parent } = iteration;
      const path = `${parent}\\${name}`;
      const added = iteration.teams.map((team): SprintStep => ({
        kind: "add",
        team,
        name,
        path,
        start,
        end,
        ...(there ? { id: there.id } : {}),
      }));
      return there ? added : [{ kind: "create", name, parent, path, start, end }, ...added];
    });
  });
  return { title, steps };
}

/** The line of one write in Changes. */
export function sprintLine(step: SprintStep): string {
  return step.kind === "create"
    ? `created ${step.name} (${dayToIso(step.start)} → ${dayToIso(step.end)})`
    : `${step.name} added to ${step.team}`;
}
