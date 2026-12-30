import { isAzdoError } from "../azdo/errors";
import type { TeamMemberAnswer, TeamSettings } from "../core/answers";
import type { Team } from "../core/sprints/model";
import { buildTeam } from "../core/sprints/teamSprints";
import type { DateRange } from "../core/sprints/workingDays";
import { myTeams, projectTeams, teamMembers, type TeamRef } from "../azdo/endpoints/teams";
import { teamDaysOff, teamFieldValues, teamIterations, teamSettings } from "../azdo/endpoints/work";
import { currentFeature, withFeature } from "../azdo/feature";
import type { Gateway } from "../azdo/gateway";
import { QueryCache } from "./data/queryCache";

// Teams and sprints (003): my teams (1 request for every project), then per followed team its
// settings, areas and sprints (3 requests), cached for an hour and cleared by Refresh
// (FR-010, SC-002). Team settings are shared with the process store (002).

const HOUR_MS = 60 * 60 * 1000;
const FEATURE = "teams and sprints";

export interface ProjectKey {
  org: string;
  project: string;
  projectId: string;
}

export interface LoadedTeam {
  team: Team;
  settings: TeamSettings;
}

export class TeamStore {
  private readonly mine: QueryCache<TeamRef[]>;
  private readonly all: QueryCache<TeamRef[]>;
  private readonly teams: QueryCache<LoadedTeam>;
  private readonly daysOff: QueryCache<DateRange[]>;
  private readonly members: QueryCache<TeamMemberAnswer[]>;
  private readonly lastFollowed = new Map<string, string[]>();

  constructor(
    private readonly gateway: Gateway,
    now: () => number = Date.now,
  ) {
    const hit = (name: string) =>
      gateway.log.cacheHit(currentFeature(), now(), { source: "memory", path: name });
    this.mine = new QueryCache("team.mine", HOUR_MS, now, hit);
    this.all = new QueryCache("team.all", HOUR_MS, now, hit);
    this.teams = new QueryCache("team.teams", HOUR_MS, now, hit);
    this.daysOff = new QueryCache("team.daysOff", HOUR_MS, now, hit);
    this.members = new QueryCache("team.members", HOUR_MS, now, hit);
  }

  get cacheHits(): number {
    return this.mine.hits + this.all.hits + this.teams.hits + this.daysOff.hits + this.members.hits;
  }

  /** The user's teams of this project (API-TEAM-1 answers for every project at once). */
  async myTeams(p: ProjectKey): Promise<TeamRef[]> {
    const all = await this.mine.get(p.org, p.org.toLowerCase(), () =>
      withFeature(FEATURE, () => myTeams(this.gateway, p.org)),
    );
    return all.filter(
      (t) =>
        t.projectId === p.projectId || t.projectName?.toLowerCase() === p.project.toLowerCase(),
    );
  }

  allTeams(p: ProjectKey): Promise<TeamRef[]> {
    return this.all.get(p.org, `${p.org}/${p.project}`.toLowerCase(), () =>
      withFeature(FEATURE, () => projectTeams(this.gateway, p.org, p.project)),
    );
  }

  /**
   * The followed teams (003/FR-002): the names saved for this project, else my teams. A saved
   * name that no longer exists is dropped silently.
   */
  async followedTeams(p: ProjectKey, saved: readonly string[] | undefined): Promise<TeamRef[]> {
    let out: TeamRef[];
    if (!saved || saved.length === 0) out = await this.myTeams(p);
    else {
      const all = await this.allTeams(p);
      const wanted = new Set(saved.map((s) => s.toLowerCase()));
      out = all.filter((t) => wanted.has(t.name.toLowerCase()) || wanted.has(t.id.toLowerCase()));
    }
    this.lastFollowed.set(
      `${p.org}/${p.project}`.toLowerCase(),
      out.map((t) => t.name),
    );
    return out;
  }

  /** The names `followedTeams` resolved last for this project, for the one team palette; none before. */
  followedNames(p: Pick<ProjectKey, "org" | "project">): string[] | undefined {
    return this.lastFollowed.get(`${p.org}/${p.project}`.toLowerCase());
  }

  team(p: ProjectKey, ref: TeamRef, member: boolean): Promise<LoadedTeam> {
    return this.teams.get(p.org, `${p.org}/${p.project}/${ref.id}`.toLowerCase(), () =>
      withFeature(FEATURE, async () => {
        const [settings, fields, iterations] = await Promise.all([
          teamSettings(this.gateway, p.org, p.project, ref.id),
          teamFieldValues(this.gateway, p.org, p.project, ref.id),
          teamIterations(this.gateway, p.org, p.project, ref.id),
        ]);
        return {
          team: buildTeam({ id: ref.id, name: ref.name, member, settings, fields, iterations }),
          settings,
        };
      }),
    );
  }

  /**
   * Every team of the project, loaded (003 FR-007, 004 FR-009): the same cached reads as the
   * followed teams, so at most once an hour. A team that cannot be read is `undefined`, never an error.
   */
  async everyTeam(p: ProjectKey): Promise<{ ref: TeamRef; loaded: LoadedTeam | undefined }[]> {
    const [all, mine] = await Promise.all([this.allTeams(p), this.myTeams(p)]);
    const mineIds = new Set(mine.map((t) => t.id));
    return Promise.all(
      all.map(async (ref) => ({
        ref,
        loaded: await this.team(p, ref, mineIds.has(ref.id)).catch(() => undefined),
      })),
    );
  }

  /** The members of a team (API-PPL-1), cached with the team metadata (017 FR-015). */
  teamMembers(p: ProjectKey, ref: TeamRef): Promise<TeamMemberAnswer[]> {
    return this.members.get(p.org, `${p.org}/${p.project}/${ref.id}`.toLowerCase(), () =>
      withFeature(FEATURE, () => teamMembers(this.gateway, p.org, p.project, ref.id)),
    );
  }

  /** Team days off of one sprint (003 story 3, P3): only when the setting asks for it. */
  teamDaysOff(p: ProjectKey, team: Team, sprintId: string): Promise<DateRange[]> {
    return this.daysOff.get(
      p.org,
      `${p.org}/${p.project}/${team.id}/${sprintId}`.toLowerCase(),
      () =>
        withFeature(FEATURE, async () => {
          try {
            return (await teamDaysOff(this.gateway, p.org, p.project, team.id, sprintId)).daysOff;
          } catch (e) {
            // An iteration the endpoint does not know answers 404: no days off known (API-TEAM-18).
            if (
              isAzdoError(e) &&
              (e.kind === "projectNotFound" || (e.kind === "http" && e.status === 404))
            )
              return [];
            throw e;
          }
        }),
    );
  }

  /** Forgets the settings, areas and sprints of these teams (040: their sprints changed). */
  forget(p: ProjectKey, teamIds: readonly string[]): void {
    for (const id of teamIds)
      this.teams.clearKey(p.org, `${p.org}/${p.project}/${id}`.toLowerCase());
  }

  clear(): void {
    this.mine.clear();
    this.all.clear();
    this.teams.clear();
    this.daysOff.clear();
    this.members.clear();
  }
}
