// Assign to… on a planner card (035/FR-015, FR-019): the keys of `data-vscode-context` the card writes, the entry of
// package.json (written from here by the catalogue test), and the candidates the host's QuickPick lists. Pure; the
// host reads the members and shows the list (constitution III).
import { activitiesOf, candidatesFor, type Candidate, type CandidatePerson } from "./candidates";
import { personMeter, type MeterData } from "./personMeter";
import { personKey } from "./reads";

export const ASSIGN_TO_COMMAND = "romeo-azdo.planner.assignTo";
export const ASSIGN_TO_TITLE = "Assign to…";

/** The webviewIds of the Release planner and the Capacity planner (their `viewType`s). */
const WEBVIEW_IDS = ["romeo-azdo.planner", "romeo-azdo.capacityPlanner"] as const;

export const assignToWhen = (): string =>
  `webviewId =~ /^(${WEBVIEW_IDS.map((id) => id.replaceAll(".", "\\.")).join("|")})$/ && plannerCard && planEditing && pbiMode`;

/** The context of a card: `ids` are the cards the command acts on (the picked ones when the card is one of them). */
export function assignMenuContext(
  ids: readonly number[],
  state: { planEditing: boolean; pbiMode: boolean },
): Record<string, unknown> {
  return { plannerCard: true, plannerCardIds: ids.join(","), ...state };
}

/** The ids a command was run on; undefined when it did not come from an editable card in PBI estimates. */
export function parseAssignTarget(argument: unknown): number[] | undefined {
  if (typeof argument !== "object" || argument === null) return undefined;
  const { plannerCard, plannerCardIds, planEditing, pbiMode } = argument as Record<string, unknown>;
  if (plannerCard !== true || planEditing !== true || pbiMode !== true) return undefined;
  const ids = (typeof plannerCardIds === "string" ? plannerCardIds : "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isSafeInteger(n) && n > 0);
  return ids.length > 0 ? ids : undefined;
}

/** The parts of package.json this menu owns, in the shape of `packageMenus` of the catalogue. */
export function assignPackageMenus(): {
  commands: { command: string; title: string; category: string }[];
  palette: { command: string; when: string }[];
  context: { command: string; when: string; group: string }[];
} {
  return {
    commands: [{ command: ASSIGN_TO_COMMAND, title: ASSIGN_TO_TITLE, category: "Romeo" }],
    palette: [{ command: ASSIGN_TO_COMMAND, when: "false" }],
    context: [{ command: ASSIGN_TO_COMMAND, when: assignToWhen(), group: "planner_card@1" }],
  };
}

/** A member of a planner team, as the members read gives it. */
export interface TeamPerson {
  team: string;
  id?: string;
  /** The sign-in name: what `System.AssignedTo` is written with. */
  signIn: string;
  name: string;
}

/** What the ranking reads of the capacity data (the page's `CapacityData`, structurally). */
export type CandidateCapacity = MeterData;

export interface RankedPerson {
  candidate: Candidate;
  signIn: string;
  name: string;
}

/** Everyone of the planner teams ranked for an item of `team` in `sprint` (FR-019); a person in two teams is two rows. */
export function rankedPeople(
  people: readonly TeamPerson[],
  data: CandidateCapacity,
  item: { team: string; sprint: string; activity?: string; estimate?: number },
): RankedPerson[] {
  const rows = people.map((p) => {
    const key = personKey({ ...(p.id ? { id: p.id } : {}), uniqueName: p.signIn }) ?? p.signIn;
    // Identity id first, then the sign-in name (API-TEAM-19, API-PPL-1).
    const {
      availability: avail,
      capacity,
      items: mine,
    } = personMeter(data, "pbiEstimates", [key, p.signIn.toLowerCase()], p.team, {
      path: item.sprint,
    });
    const person: CandidatePerson = {
      person: `${p.team}\u0000${p.signIn}`,
      team: p.team,
      activities: avail ? activitiesOf(avail) : [],
      ...(capacity === undefined ? {} : { capacity: capacity.value }),
      items: mine,
    };
    return { person, from: p };
  });
  const bySlot = new Map(rows.map((r) => [r.person.person, r.from]));
  return candidatesFor(
    rows.map((r) => r.person),
    {
      team: item.team,
      ...(item.activity === undefined ? {} : { activity: item.activity }),
      ...(item.estimate === undefined ? {} : { estimate: item.estimate }),
    },
  ).map((candidate) => {
    const from = bySlot.get(candidate.person) as TeamPerson;
    return { candidate, signIn: from.signIn, name: from.name };
  });
}

/** The description of a row of the pick list: team, activity match and free room ("+3" is the estimate it would add). */
export function candidateDescription(c: Candidate, activity?: string): string {
  const parts = [c.team];
  if (activity !== undefined) parts.push(c.activityMatch ? activity : `no ${activity} capacity`);
  parts.push(
    c.free === undefined ? "no capacity" : `${String(c.free)} free${c.over ? ", over" : ""}`,
  );
  if (c.preview !== undefined) parts.push(`+${String(c.preview)}`);
  return parts.join(" · ");
}
