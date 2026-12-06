// The Capacity planner's board (035/FR-001–FR-004): what the People layout (`people/layout.ts`) and the meters
// (`people/load.ts`, `availability.ts`, `conversion.ts`) say, as the models `PeopleBoard` draws. Pure; the page only
// holds the folds and the grouping. Sprints are matched by name (the last segment of the iteration path).
import { createElement } from "react";
import type { Day } from "../../core/planner/dates.ts";
import { unitsOfHours } from "../../core/planner/people/conversion.ts";
import {
  daysOffIn,
  teamHours,
  totalHours,
  workingDaysOf,
  type Availability,
} from "../../core/planner/people/availability.ts";
import {
  layoutByPerson,
  layoutByTeam,
  personPieces,
  type PeopleCard,
  type PeopleInput,
  type PeopleLane,
  type SprintMeter,
} from "../../core/planner/people/layout.ts";
import { meterOf, type LoadItem, type Meter } from "../../core/planner/people/load.ts";
import type {
  CadenceSprint,
  CapacityData,
  PlanItem,
  PlanSnapshot,
  PlanType,
} from "../plannerProtocol.ts";
import { Avatar } from "../components/Avatar/Avatar.tsx";
import type { LoadMeterModel } from "../components/LoadMeter/LoadMeter.tsx";
import type {
  PeopleAxisRow,
  PeopleBoardLabels,
  PeopleBoardNote,
  PeopleCellModel,
  PeopleGroupModel,
  PeopleLaneModel,
} from "../components/PeopleBoard/PeopleBoard.tsx";
import type { PlanItemModel } from "../components/PlanCard/planCardTypes.ts";
import { TeamBadge } from "../components/TeamBadge/TeamBadge.tsx";
import type { TypeInfo } from "../components/types.ts";
import { teamsOf } from "./board.ts";

/** Pixels per day of the board: a two-week sprint is 180 px. */
export const PX_PER_DAY = 180 / 14;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthDay = (day: Day): string => {
  const d = new Date(day * 86_400_000);
  return `${MONTHS[d.getUTCMonth()] ?? ""} ${String(d.getUTCDate())}`;
};
const dates = (s: CadenceSprint): string => {
  const a = monthDay(s.start);
  const b = monthDay(s.end);
  return a.slice(0, 3) === b.slice(0, 3) ? `${a} – ${b.slice(4)}` : `${a} – ${b}`;
};

const nameKey = (path: string): string => (path.split("\\").pop() ?? path).toLowerCase();
const round1 = (n: number): number => Math.round(n * 10) / 10;

export const PEOPLE_LABELS: PeopleBoardLabels = {
  more: (count, over) => `+${String(count)} more${over ? ` · ${over} over` : ""}`,
  moreTip: "Opens the whole row: every item of this person in every sprint",
  showMore: "▾ Show more",
  showLess: "▴ Show less",
  foldAll: "Fold all",
  unfoldAll: "Unfold all",
  loading: "Loading the people",
};

export interface CapacityBoardInput {
  plan: PlanSnapshot;
  capacity?: CapacityData;
  grouping: "team" | "person";
  everyone: boolean;
  today: Day;
  /** The lanes shown whole (all their cards). */
  open: ReadonlySet<string>;
  /** The Unassigned section of By person is open though it has many items. */
  unassignedOpen: boolean;
  onToggleUnassigned?: () => void;
}

export interface CapacityBoardModel {
  axisRows: PeopleAxisRow[];
  /** The corner line under the sprint rows: "2 teams". */
  axisLabel: string;
  groups: PeopleGroupModel[];
  note?: PeopleBoardNote;
  /** How capacity is counted, in words; none: capacity is Off. */
  modeLabel?: string;
  /** The unit after the numbers of a meter: "h" in Task hours, none in estimates. */
  unit: "h" | "";
  unassigned: number;
  withoutSkill: number;
  noVelocity: string[];
  /** Every lane key, and those whose cells hide cards (for "Fold all"). */
  laneKeys: string[];
}

interface TeamSpan {
  sprint: CadenceSprint;
  x: number;
  w: number;
}

/** One cadence's sprints of a team, placed on the days of the release. */
function spansOf(plan: PlanSnapshot, team: string, origin: Day): TeamSpan[] {
  const sprints = plan.cadences
    .filter((c) => c.teams.includes(team))
    .flatMap((c) => c.sprints)
    .sort((a, b) => a.start - b.start);
  return sprints.map((sprint, i) => {
    const next = sprints[i + 1];
    const finish = next ? next.start : sprint.end + 1;
    return {
      sprint,
      x: Math.round((sprint.start - origin) * PX_PER_DAY),
      w: Math.round((finish - sprint.start) * PX_PER_DAY),
    };
  });
}

const typeOf = (types: readonly PlanType[] | undefined, name: string): TypeInfo => {
  const found = types?.find((t) => t.name === name);
  return found
    ? { name: found.name, color: found.color, icon: found.icon }
    : { name, color: "var(--fg-muted)", icon: "" };
};

const toModel = (m: Meter, extra: Partial<LoadMeterModel> = {}): LoadMeterModel => ({
  planned: round1(m.inProgress + m.notStarted),
  done: m.done,
  inProgress: m.inProgress,
  capacity: m.capacity ?? 0,
  ...(m.capacity === undefined ? { estimated: true } : {}),
  unit: m.unit,
  ...extra,
});

/** The Capacity planner's board from the plan and the capacity reads. */
export function buildCapacityBoard(input: CapacityBoardInput): CapacityBoardModel {
  const { plan, capacity, grouping, everyone, today } = input;
  const mode = capacity?.mode;
  const unit: "h" | "" = mode === "taskHours" ? "h" : "";
  const teams = teamsOf(plan);
  // One shared day axis, from the earliest sprint of the teams shown: no blank span before it.
  const shown = teams.filter(
    (t) =>
      plan.items.some((i) => i.lane === t) ||
      (capacity?.availability ?? []).some((a) => a.team === t),
  );
  const releaseStart = Math.min(
    ...plan.cadences
      .filter((c) => (shown.length ? shown : teams).some((t) => c.teams.includes(t)))
      .flatMap((c) => c.sprints.map((s) => s.start)),
    Number.MAX_SAFE_INTEGER,
  );
  const origin =
    Number.isFinite(releaseStart) && releaseStart < Number.MAX_SAFE_INTEGER ? releaseStart : today;
  const spans = new Map(teams.map((t) => [t, spansOf(plan, t, origin)]));
  const requirement = capacity?.requirementType ?? plan.levels.requirement.types[0] ?? "";
  const modeLabel =
    mode === "taskHours"
      ? "Task hours"
      : mode === "pbiEstimates"
        ? `${requirement} estimates`
        : undefined;

  // Axis: one row per cadence, the first team of each leading it.
  const axisRows: PeopleAxisRow[] = plan.cadences
    .filter((c) => c.teams.some((t) => (shown.length ? shown : teams).includes(t)))
    .map((c) => {
      const team = c.teams.find((t) => (shown.length ? shown : teams).includes(t)) ?? "";
      const own = spans.get(team) ?? spansOf(plan, team, origin);
      return {
        key: c.key,
        team,
        columns: own.map((sp) => ({
          key: String(sp.sprint.start),
          label: sp.sprint.name,
          sub: dates(sp.sprint),
          x: sp.x,
          w: sp.w,
          current: sp.sprint.start <= today && today <= sp.sprint.end,
        })),
      };
    });

  // People: the Capacity pages' members, with their skills (activities with hours) in each team.
  const names = new Map((capacity?.people ?? []).map((p) => [p.key, p.name]));
  // The plan's own assignees (every mode, capacity Off too): their names, and a lane for each.
  for (const i of plan.items)
    if (i.assignee && !names.has(i.assignee.key)) names.set(i.assignee.key, i.assignee.name);
  const members = new Map<string, { teams: Set<string>; skills: Record<string, Set<string>> }>();
  for (const a of capacity?.availability ?? []) {
    const m = members.get(a.person) ?? { teams: new Set(), skills: {} };
    m.teams.add(a.team);
    const set = (m.skills[a.team] ??= new Set());
    for (const [act, hours] of Object.entries(a.hours)) if (act !== "" && hours > 0) set.add(act);
    members.set(a.person, m);
  }
  const loads = capacity?.loads ?? [];
  const loadOf = new Map(loads.map((l) => [l.item.id, l.item]));
  const cardsRaw = plan.items.filter(
    (i): i is PlanItem & { lane: string } =>
      (i.level === "requirement" || i.level === "bug") && i.lane !== undefined,
  );
  const cards: PeopleCard[] = cardsRaw.map((i) => {
    const assignee = i.assignee?.key;
    return {
      id: i.id,
      kind: i.level === "bug" ? "bug" : "requirement",
      category: i.category,
      team: i.lane,
      sprint: nameKey(i.iterationPath),
      ...(assignee ? { assignee } : {}),
    };
  });
  const layoutInput: PeopleInput = {
    teams,
    sprints: Object.fromEntries(
      teams.map((t) => [t, (spans.get(t) ?? []).map((sp) => nameKey(sp.sprint.name))]),
    ),
    activities: capacity?.activities ?? [],
    ...(mode ? { mode } : {}),
    people: [...members]
      .map(([key, m]) => ({
        key,
        name: names.get(key) ?? key,
        teams: [...m.teams],
        skills: Object.fromEntries(Object.entries(m.skills).map(([t, set]) => [t, [...set]])),
      }))
      .concat(
        [...names]
          .filter(([key]) => !members.has(key))
          .map(([key, name]) => ({ key, name, teams: [], skills: {} })),
      ),
    cards,
    // Task hours loads are Tasks, not the cards: every member of the Capacity pages is a lane.
    everyone: everyone || mode === "taskHours",
  };

  // Meters.
  const conversion = capacity?.conversion;
  const velocityOfTeam = (team: string): number | undefined =>
    capacity?.velocity.find((v) => v.team === team)?.value;
  const availability = capacity?.availability ?? [];
  const availOf = (person: string, team: string, sprint: CadenceSprint): Availability | undefined =>
    availability.find(
      (a) => a.person === person && a.team === team && nameKey(a.sprint) === nameKey(sprint.name),
    );
  const itemsIn = (team: string, sprint: CadenceSprint, who?: string): LoadItem[] =>
    loads
      .filter(
        (l) =>
          l.team === team &&
          nameKey(l.sprint) === nameKey(sprint.name) &&
          (who === undefined || l.item.assignee === who),
      )
      .map((l) => l.item);
  /** Capacity of a person in a sprint of a team, in the unit of the mode; none: not known. */
  const capacityOf = (
    person: string,
    team: string,
    sprint: CadenceSprint,
  ): { value: number; full: number } | undefined => {
    const a = availOf(person, team, sprint);
    if (!a || !mode) return undefined;
    const hours = totalHours(a);
    const sprintDays = { path: sprint.name, start: sprint.start, finish: sprint.end };
    const withOff = workingDaysOf({ sprint: sprintDays, teamDaysOff: [], daysOff: a.daysOff });
    const without = workingDaysOf({ sprint: sprintDays, teamDaysOff: [], daysOff: [] });
    const factor = withOff > 0 ? without / withOff : 1;
    if (mode === "taskHours") return { value: hours, full: round1(hours * factor) };
    if (!conversion) return undefined;
    const sameSprint = availability.filter(
      (x) => x.team === team && nameKey(x.sprint) === nameKey(sprint.name),
    );
    const units = unitsOfHours(conversion, hours, {
      hours: teamHours(sameSprint),
      ...(velocityOfTeam(team) === undefined ? {} : { velocity: velocityOfTeam(team) as number }),
    });
    return units === undefined ? undefined : { value: round1(units), full: round1(units * factor) };
  };
  const personMeter = (
    person: string,
    team: string,
    sprint: CadenceSprint,
  ): { meter: Meter; model: LoadMeterModel } | undefined => {
    if (!mode) return undefined;
    const cap = capacityOf(person, team, sprint);
    const a = availOf(person, team, sprint);
    const meter = meterOf(
      itemsIn(team, sprint, person),
      capacity?.daysOffInMeters || cap === undefined ? cap?.value : cap.full,
      unit,
    );
    const off = a
      ? daysOffIn(a, { path: sprint.name, start: sprint.start, finish: sprint.end })
      : [];
    const model = toModel(meter, {
      ...(capacity?.daysOffInMeters && cap && cap.full > cap.value
        ? { sprintCapacity: cap.full }
        : {}),
      ...(capacity?.daysOffInMeters && off.length > 0
        ? { daysOff: `Off on ${off.map((d) => d.slice(5)).join(", ")}` }
        : {}),
    });
    return { meter, model };
  };

  // Cards.
  const teamIndex = (team: string): number => Math.max(0, teams.indexOf(team));
  const cardModel = (id: number): PlanItemModel | undefined => {
    const item = cardsRaw.find((i) => i.id === id);
    if (!item) return undefined;
    const load = loadOf.get(id);
    const amount = mode === "pbiEstimates" ? load?.amount : undefined;
    const who = item.assignee?.name;
    return {
      level: item.level === "bug" ? "bug" : "requirement",
      id,
      title: item.title,
      type: typeOf(plan.types, item.type),
      category: item.category,
      hue: `var(--team-${String(teamIndex(item.lane) % 8)})`,
      tone: item.tone,
      badges: item.badges,
      effort:
        amount !== undefined
          ? String(amount)
          : item.effort === undefined
            ? "–"
            : `${String(item.effort)}d`,
      ...(who ? { who } : {}),
    };
  };

  const laneKeys: string[] = [];
  const cellsOf = (
    lane: PeopleLane,
    withMeter: (sprint: CadenceSprint) => LoadMeterModel | undefined,
  ) => {
    const own = spans.get(lane.team) ?? [];
    return lane.cells.flatMap((cell, index): PeopleCellModel[] => {
      const sp = own.find((x) => nameKey(x.sprint.name) === cell.sprint);
      if (!sp) return [];
      const meter = withMeter(sp.sprint);
      return [
        {
          col: index, // the board keys a cell's cards by it: one per cell
          x: sp.x,
          w: sp.w,
          ...(meter ? { meter } : {}),
          items: cell.cardIds.flatMap((id) => cardModel(id) ?? []),
        },
      ];
    });
  };
  const skillText = (lane: PeopleLane): string => lane.skills.join(", ");
  const personLane = (lane: PeopleLane, byPerson: boolean): PeopleLaneModel => {
    laneKeys.push(lane.key);
    const person = lane.person ?? "";
    return {
      key: lane.key,
      open: input.open.has(lane.key),
      cells: cellsOf(lane, (s) => personMeter(person, lane.team, s)?.model),
      label: byPerson
        ? {
            name: lane.team,
            lead: createElement(TeamBadge, { name: lane.team, size: "sm" }),
            ...(skillText(lane) ? { sub: skillText(lane) } : {}),
          }
        : {
            name: lane.name ?? person,
            lead: createElement(Avatar, { name: lane.name ?? person, size: "sm", card: false }),
            ...(skillText(lane) ? { sub: skillText(lane) } : {}),
          },
    };
  };

  const model = (
    groups: PeopleGroupModel[],
    counts: { unassigned: number; withoutSkill: number },
  ): CapacityBoardModel => {
    const empty = groups.every((g) => g.lanes.length === 0 && !g.action);
    return {
      axisRows,
      axisLabel: `${String((shown.length ? shown : teams).length)} ${(shown.length ? shown : teams).length === 1 ? "team" : "teams"}`,
      groups,
      ...(empty
        ? {
            note: {
              kind: mode ? ("empty" as const) : ("noMode" as const),
              title: mode ? "No people to show" : "No people to show yet",
              text: mode
                ? "No one has capacity or items in this release."
                : "Choose how this project counts capacity to see the people of each team and their load.",
            },
          }
        : {}),
      ...(modeLabel ? { modeLabel } : {}),
      unit,
      ...counts,
      noVelocity:
        mode === "pbiEstimates" && conversion?.kind === "velocity"
          ? (capacity?.velocity ?? []).filter((v) => v.value === undefined).map((v) => v.team)
          : [],
      laneKeys,
    };
  };

  if (grouping === "team") {
    const layout = layoutByTeam(layoutInput);
    const groups: PeopleGroupModel[] = [];
    for (const section of layout.sections) {
      const count = new Set(
        section.groups.flatMap((g) => g.lanes.flatMap((l) => (l.person ? [l.person] : []))),
      ).size;
      const own = spans.get(section.team) ?? [];
      const header: PeopleGroupModel = {
        key: `team|${section.team}`,
        name: section.team,
        sub: `${String(count)} ${count === 1 ? "person" : "people"}`,
        lead: createElement(TeamBadge, { name: section.team, size: "sm" }),
        starts: own.map((sp) => ({
          key: String(sp.sprint.start),
          x: sp.x,
          label: sp.sprint.name,
        })),
        lanes: [],
      };
      if (!mode) {
        groups.push({
          ...header,
          lanes: section.groups.flatMap((g) => g.lanes.map((l) => personLane(l, false))),
        });
        continue;
      }
      groups.push(header);
      for (const g of section.groups) {
        const lanes = g.lanes.map((lane): PeopleLaneModel => {
          if (lane.kind === "person") return personLane(lane, false);
          laneKeys.push(lane.key);
          return {
            key: lane.key,
            pool: true,
            open: input.open.has(lane.key),
            cells: cellsOf(lane, () => undefined),
            label: {
              name: lane.skill ? `${lane.skill} pool` : "No skill pool",
              lines: [{ text: "unassigned items" }],
            },
          };
        });
        // The skill's bar: the people's meters added up, the pool's open work with them.
        const meters = own.flatMap((sp) => {
          const parts = g.lanes.flatMap((lane) => {
            if (lane.kind !== "person") {
              const items = lane.cells
                .filter((c) => c.sprint === nameKey(sp.sprint.name))
                .flatMap((c) => c.cardIds.flatMap((id) => loadOf.get(id) ?? []));
              return items.length ? [meterOf(items, undefined, unit)] : [];
            }
            const m = personMeter(lane.person ?? "", lane.team, sp.sprint);
            return m ? [m.meter] : [];
          });
          if (parts.length === 0) return [];
          const sum = (f: (m: Meter) => number): number =>
            round1(parts.reduce((s, m) => s + f(m), 0));
          const caps = parts.filter((m) => m.capacity !== undefined);
          const total: Meter = {
            done: sum((m) => m.done),
            inProgress: sum((m) => m.inProgress),
            notStarted: sum((m) => m.notStarted),
            ...(caps.length
              ? { capacity: round1(caps.reduce((s, m) => s + (m.capacity ?? 0), 0)) }
              : {}),
            over: false,
            notEstimated: sum((m) => m.notEstimated),
            unit,
          };
          return [{ key: String(sp.sprint.start), x: sp.x, w: sp.w, meter: toModel(total) }];
        });
        const members = g.lanes.filter((l) => l.kind === "person").length;
        const poolItems = g.lanes
          .filter((l) => l.kind === "pool")
          .reduce((n, l) => n + l.cells.reduce((m, c) => m + c.cardIds.length, 0), 0);
        groups.push({
          key: `${section.team}|${g.skill ?? ""}`,
          name: g.skill ?? "No skill",
          sub: [
            ...(members > 0 ? [`${String(members)} ${members === 1 ? "person" : "people"}`] : []),
            ...(poolItems > 0 ? [`${String(poolItems)} unassigned`] : []),
          ].join(" · "),
          ...(g.skill === undefined && g.lanes.some((l) => l.kind === "pool")
            ? { warn: true }
            : {}),
          ...(meters.length ? { meters } : {}),
          lanes,
        });
      }
    }
    return model(groups, { unassigned: layout.unassignedCount, withoutSkill: layout.noSkillCount });
  }

  // By person: a section per person (the aggregate bar over all their teams), then Unassigned.
  const layout = layoutByPerson(layoutInput);
  const groups: PeopleGroupModel[] = layout.sections.map((section) => {
    const parts: SprintMeter[] = section.lanes.flatMap((lane) =>
      (spans.get(lane.team) ?? []).flatMap((sp): SprintMeter[] => {
        const m = personMeter(section.person, lane.team, sp.sprint);
        return m
          ? [
              {
                sprint: { path: sp.sprint.name, start: sp.sprint.start, finish: sp.sprint.end },
                meter: m.meter,
                teamDaysOff: [],
                daysOff: availOf(section.person, lane.team, sp.sprint)?.daysOff ?? [],
              },
            ]
          : [];
      }),
    );
    const meters = mode
      ? personPieces(parts).map((piece) => ({
          key: `${String(piece.start)}`,
          x: Math.round((piece.start - origin) * PX_PER_DAY),
          w: Math.round((piece.end + 1 - piece.start) * PX_PER_DAY),
          meter: toModel(piece.meter),
        }))
      : [];
    return {
      key: `person|${section.person}`,
      name: section.name,
      sub: `${String(section.lanes.length)} ${section.lanes.length === 1 ? "team" : "teams"}`,
      lead: createElement(Avatar, { name: section.name, size: "sm", card: false }),
      ...(meters.length ? { meters } : {}),
      lanes: section.lanes.map((lane) => personLane(lane, true)),
    };
  });
  const un = layout.unassigned;
  if (un) {
    const shown = !un.folded || input.unassignedOpen;
    groups.push({
      key: "unassigned",
      name: "Unassigned",
      sub: `${String(un.count)} items`,
      ...(un.folded
        ? {
            action: {
              text: input.unassignedOpen ? "Hide" : "Show",
              onClick: () => input.onToggleUnassigned?.(),
            },
          }
        : {}),
      lanes: shown
        ? un.lanes.map((lane): PeopleLaneModel => {
            laneKeys.push(lane.key);
            return {
              key: lane.key,
              pool: true,
              open: input.open.has(lane.key),
              cells: cellsOf(lane, () => undefined),
              label: {
                name: lane.team,
                lead: createElement(TeamBadge, { name: lane.team, size: "sm" }),
              },
            };
          })
        : [],
    });
  }
  return model(groups, { unassigned: layout.unassignedCount, withoutSkill: 0 });
}
