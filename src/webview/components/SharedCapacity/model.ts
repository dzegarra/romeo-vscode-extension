// The Members capacity view's model (045/FR-001–FR-007, FR-020): what `planner/sharedBoard.ts` builds from the
// host's data and the screen draws. Positions are days (`Day`); an end is exclusive. Pure.
import type { Cadence } from "../../../core/planner/cadences.ts";
import type { Day } from "../../../core/planner/dates.ts";
import type { Period } from "../../../core/planner/people/sharedSplit.ts";
import { monthDay, rangeText } from "../PlannerAxis/PlannerAxis.tsx";

/** In Azure DevOps (solid), proposed (dashed), edited and not applied (accent). */
export type BlockStatus = "ado" | "proposed" | "edited";

/** A team's part of a block: the thin strip under it. */
export interface StripPart {
  team: string;
  hours: number;
}

/** Hours per day over a range of days: its height is `hours`. */
export interface HourBlock {
  start: Day;
  end: Day;
  hours: number;
  status: BlockStatus;
  strip: StripPart[];
  title: string;
}

/** Working days with no hours (FR-020). */
export interface Hole {
  start: Day;
  end: Day;
  text: string;
}

/** Days off, merged across the person's teams; `warning` when only some of the teams have them. */
export interface OffBand {
  start: Day;
  end: Day;
  label: string;
  warning?: boolean;
  title: string;
}

/** One range of days off of a person, as the days-off rows list it (T012); `start` and `end` are ISO dates, end inclusive. */
export interface DaysOffRow {
  start: string;
  end: string;
  /** "Dec 24 – Jan 1 · 6 days". */
  text: string;
  /** One team only (FR-009): "only in Team A". */
  warning?: string;
}

/** A typed part of days off after a team's last sprint: not written (FR-010). */
export interface DaysOffBeyondRow {
  team: string;
  /** "Jan 25 – Feb 3". */
  text: string;
}

/** One activity of an opened person: its hours per period. */
export interface ActivityRow {
  key: string;
  label: string;
  blocks: HourBlock[];
}

/** What a team sprint gets; `avg`: the average of days with different hours (another cadence). */
export interface GetBox {
  start: Day;
  end: Day;
  hours: number;
  avg: boolean;
  title: string;
}

export interface TeamGets {
  team: string;
  boxes: GetBox[];
}

/** A sprint of one of the person's teams: where a selection snaps. */
export interface SnapSprint {
  team: string;
  name: string;
  start: Day;
  end: Day;
}

/** A team of the person and where they take part (045/FR-018): "Team B: not in Sprint 5–6", and Leave. */
export interface TeamPart {
  teamId: string;
  team: string;
  /** "Team B: not in Sprint 5–6"; none when they take part in every sprint shown. */
  notIn?: string;
  /** The sprints they take part in, in date order: Leave "from a sprint on" offers them. */
  taking: { sprintId: string; name: string }[];
}

export interface PersonRow {
  id: string;
  name: string;
  /** Under the name: "8 h/day", "Team A only", "no history". */
  sub: string;
  teams: string[];
  blocks: HourBlock[];
  holes: Hole[];
  off: OffBand[];
  /** The ranges of the days-off rows: the typed list when the lead changed it, else the merged days read. */
  daysOff: DaysOffRow[];
  /** The lead changed this person's days off (not applied). */
  daysOffEdited: boolean;
  /** Typed parts beyond a team's last sprint. */
  daysOffBeyond: DaysOffBeyondRow[];
  activities: ActivityRow[];
  /** Activities with no hours: "3 more activities: no hours". */
  moreActivities: number;
  gets: TeamGets[];
  /** The person's teams' sprints, in the order of the teams, to snap a selection to. */
  snap: SnapSprint[];
  /** Where they take part in each of their teams (FR-018). */
  parts?: TeamPart[];
}

export interface SharedModel {
  /** One ruler per cadence (teams with the same sprint dates share one). */
  cadences: Cadence[];
  from: Day;
  to: Day;
  today: Day;
  /** The release's last day: a dashed line after it. */
  releaseEnd: Day;
  releaseName: string;
  people: PersonRow[];
  /** The people with holes: the header's "N people with unplanned days". */
  unplanned: number;
  /** The activities of the editor, in order ("" is the unassigned activity). */
  activities: { key: string; label: string }[];
  /** Each person's periods after proposals and edits: what `applyShared` sends. */
  periods: Record<string, Period[]>;
}

/** The sprints a click or a drag covers, snapped to the person's teams' sprint starts and ends (FR-003). */
export interface Selection {
  start: Day;
  end: Day;
  /** "Sprint 45", or "Sprint 44 – Sprint 45". */
  name: string;
  /** "Team A · Jan 18 – 29". */
  dates: string;
  /** What the other teams do with it. */
  notes: string[];
}

/** The sprint of the first team that covers `day`, else the next one that starts, else the last. */
function sprintAt(snap: readonly SnapSprint[], day: Day): SnapSprint | undefined {
  return (
    snap.find((s) => s.start <= day && day <= s.end) ??
    [...snap].filter((s) => s.start > day).sort((a, b) => a.start - b.start)[0] ??
    [...snap].sort((a, b) => b.end - a.end)[0]
  );
}

/** The selection from the day of the press to the day of the release (either order); undefined: no sprint. */
export function selectionOf(
  snap: readonly SnapSprint[],
  a: Day,
  b: Day,
  today?: Day,
): Selection | undefined {
  const first = sprintAt(snap, Math.min(a, b));
  const last = sprintAt(snap, Math.max(a, b));
  if (!first || !last) return undefined;
  // The same team's sprints from the first to the last; the others only for the notes.
  const start = first.start;
  const end = Math.max(last.end, first.end);
  if (today !== undefined && end < today) return undefined;
  const mine = snap.filter(
    (s) => s.team === first.team && s.start >= start && s.end <= end && s.end >= start,
  );
  const names = mine.map((s) => s.name);
  const name = names.length > 1 ? `${names[0] ?? ""} – ${names.at(-1) ?? ""}` : (names[0] ?? "");
  const notes: string[] = [];
  for (const team of new Set(snap.map((s) => s.team))) {
    if (team === first.team) continue;
    const over = snap.filter((s) => s.team === team && s.end >= start && s.start <= end);
    if (over.length === 0) continue;
    const aligned = over[0]?.start === start && over.at(-1)?.end === end;
    notes.push(
      `${team}: ${over.map((s) => s.name).join(", ")} from ${monthDay(start)}` +
        (aligned ? "" : " (gets the average of its days)"),
    );
  }
  return { start, end, name, dates: `${first.team} · ${rangeText(start, end)}`, notes };
}

/** "Sprint 5–6" for consecutive sprints named alike, else "A – B"; several runs are joined by commas. */
export function sprintRunsText(
  names: readonly string[],
  runs: readonly (readonly number[])[],
): string {
  return runs
    .map((run) => {
      const first = names[run[0] ?? 0] ?? "";
      const last = names[run.at(-1) ?? 0] ?? "";
      if (run.length === 1) return first;
      const a = /^(.*?)(\d+)$/.exec(first);
      const b = /^(.*?)(\d+)$/.exec(last);
      return a && b && a[1] === b[1] ? `${first}–${b[2] ?? ""}` : `${first} – ${last}`;
    })
    .join(", ");
}
