import type { SprintStripModel } from "../../webview/protocol";
import type { StripDay } from "../../webview/components/SprintStrip/SprintStrip";
import { dateRange, day } from "../myWork/viewModel";
import type { Sprint, SprintGroup } from "../sprints/model";
import { sprintStatus } from "../sprints/teamSprints";

// The sprint strip (010 story 1, data-model.md SprintStrip): the current sprint with both dates
// that ends first among the followed teams, its working days and its teams. The name is the
// iteration's own (constitution I). The current sprint is the server's (API-TEAM-11): one that
// has passed its finish date stays current, and shows as ended.

export interface StripInput {
  /** The current sprints of the followed teams, each with its teams (003/FR-004). */
  groups: readonly SprintGroup[];
  /** Today as `YYYY-MM-DD`, local. */
  today: string;
  /** 003 is still loading. */
  loading?: boolean;
}

const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DAY_MS = 86_400_000;
const toUtc = (d: string) =>
  Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

const dated = (s: Sprint): s is Sprint & { start: string; finish: string } =>
  s.start !== undefined && s.finish !== undefined;

/** One segment per working day of the sprint, first and last day included (003/FR-006). */
function stripDays(start: string, finish: string, workingDays: readonly string[], today: string) {
  const working = new Set(workingDays.map((d) => d.toLowerCase()));
  const out: StripDay[] = [];
  for (let t = toUtc(start), end = toUtc(finish); t <= end; t += DAY_MS) {
    if (!working.has(DAY_NAMES[new Date(t).getUTCDay()] ?? "")) continue;
    const d = iso(t);
    out.push(d < today ? "past" : d === today ? "today" : "left");
  }
  return out;
}

export function buildStrip(input: StripInput): SprintStripModel | { skeleton: true } | undefined {
  if (input.loading) return { skeleton: true };
  const candidates = input.groups
    .filter((g) => dated(g.sprint) && g.teams.length > 0)
    .sort(
      (a, b) =>
        (a.sprint.finish ?? "").localeCompare(b.sprint.finish ?? "") ||
        (a.sprint.start ?? "").localeCompare(b.sprint.start ?? "") ||
        a.sprint.name.localeCompare(b.sprint.name),
    );
  const chosen = candidates[0];
  if (!chosen || !dated(chosen.sprint)) return undefined;
  const { sprint } = chosen;
  const team = chosen.teams[0]!;

  // Teams of other groups on exactly the same dates are listed with it; the rest are "other dates".
  const same = (s: Sprint) => s.start === sprint.start && s.finish === sprint.finish;
  const teams: string[] = [];
  let otherDates = 0;
  const tooltip: string[] = [];
  for (const g of input.groups)
    for (const t of g.teams) {
      if (same(g.sprint)) teams.push(t.name);
      else otherDates++;
      const dates = dated(g.sprint) ? dateRange(g.sprint.start, g.sprint.finish) : "no dates";
      tooltip.push(`${t.name} · ${g.sprint.name} · ${dates}`);
    }

  const status = sprintStatus(sprint, team, input.today);
  const ended = status.kind === "ended";
  const days = ended
    ? stripDays(sprint.start, sprint.finish, team.workingDays, input.today).map(
        () => "past" as const,
      )
    : stripDays(sprint.start, sprint.finish, team.workingDays, input.today);
  const daysLeft =
    status.kind === "running" ? status.daysLeft : status.kind === "notStarted" ? days.length : 0;
  const running = status.kind === "running";
  return {
    name: sprint.name,
    days,
    daysLeft,
    lastDay: running && daysLeft === 1,
    urgent: running && daysLeft <= 2,
    ...(ended ? { ended: status.nextStart ? { nextStart: day(status.nextStart) } : {} } : {}),
    teams,
    otherDates,
    tooltip,
  };
}
