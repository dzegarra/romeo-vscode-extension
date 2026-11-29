import { candidates, teamList, type Person, type TeamChoice, type UserRef } from "../team/people";
import type { PeoplePicker } from "./types";

// The People button and picker of the Whole team view (015 US1) as the page draws them: who is
// shown (hand-picked and by ticked team), the Teams list, the candidates, and the read of the
// members. Pure: the stores give it what they hold.

export type ReadState = "ready" | "loading" | "failed";

export interface PickerInput {
  user: UserRef;
  /** Hand-picked. */
  people: readonly Person[];
  /** Ticked. */
  teams: readonly TeamChoice[];
  /** The teams offered: the sidebar's, else the user's own. */
  available: readonly TeamChoice[];
  /** Members per team id (ready ones only). */
  members: ReadonlyMap<string, readonly Person[]>;
  /** The read of a team's members; undefined: not asked yet. */
  memberState: (teamId: string) => ReadState | undefined;
  /** The read of the list of offered teams itself. */
  offered: ReadState;
}

export function buildPicker(input: PickerInput): PeoplePicker {
  const rows = teamList({ available: input.available, ticked: input.teams });
  const stateOf = (t: TeamChoice): ReadState =>
    !t.projectId ? "failed" : (input.memberState(t.id) ?? "loading");
  const list = candidates({ ...input, available: input.available });
  const teams = rows.map(({ team, ticked }) => {
    const state = stateOf(team);
    const members = input.members.get(team.id);
    return {
      id: team.id,
      name: team.name,
      projectId: team.projectId,
      ticked,
      state,
      ...(state === "ready" && members ? { members: members.length } : {}),
    };
  });
  const people = list.map((c) => ({
    id: c.person.id,
    name: c.person.name,
    ...(c.person.uniqueName ? { uniqueName: c.person.uniqueName } : {}),
    ...(c.person.personKey ? { personKey: c.person.personKey } : {}),
    chosen: c.chosen,
    ...(c.via !== undefined ? { via: c.via } : {}),
  }));
  return {
    count: list.filter((c) => c.chosen).length,
    teams,
    people,
    ...stateOfRead(input.offered, teams),
  };
}

function stateOfRead(
  offered: ReadState,
  teams: readonly { state: ReadState }[],
): { state?: "loading" | "failed" } {
  if (offered !== "ready") return { state: offered };
  if (teams.some((t) => t.state === "loading")) return { state: "loading" };
  if (teams.length > 0 && teams.every((t) => t.state === "failed")) return { state: "failed" };
  return {};
}
