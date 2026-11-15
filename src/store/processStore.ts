import { AzdoError, isAzdoError } from "../azdo/errors";
import { processTypes, typeStates } from "../azdo/endpoints/process";
import type { TeamSettings } from "../core/answers";
import { backlogConfiguration } from "../azdo/endpoints/work";
import { typeCategories } from "../azdo/endpoints/wit";
import { currentFeature, withFeature } from "../azdo/feature";
import type { Gateway } from "../azdo/gateway";
import type { ProcessModel, TeamBacklogModel } from "../core/process/model";
import { buildProcessModel, fallbackTypeNames } from "../core/process/processModel";
import { buildTeamBacklog } from "../core/process/teamBacklog";
import { TtlCache } from "./cache";

// The process model per project and the backlog model per team (002/FR-011): memory cache
// for 24 h, cleared by Refresh. Cold cost: process types + categories once per project, one
// backlog configuration per team (SC-003); team settings come from the team store (003).

const DAY_MS = 24 * 60 * 60 * 1000;
const FEATURE = "process model";

export interface ProjectRef {
  org: string;
  project: string;
  templateTypeId: string;
}

export class ProcessStore {
  private readonly models: TtlCache<ProcessModel>;
  private readonly backlogs: TtlCache<TeamBacklogModel | undefined>;

  constructor(
    private readonly gateway: Gateway,
    now: () => number = Date.now,
  ) {
    const hit = () => gateway.log.cacheHit(currentFeature(), now());
    this.models = new TtlCache(DAY_MS, now, hit);
    this.backlogs = new TtlCache(DAY_MS, now, hit);
  }

  get cacheHits(): number {
    return this.models.hits + this.backlogs.hits;
  }

  processModel(p: ProjectRef): Promise<ProcessModel> {
    return this.models.get(`${p.org}/${p.project}`.toLowerCase(), () =>
      withFeature(FEATURE, () => this.loadModel(p)),
    );
  }

  /**
   * The team's backlog model, or undefined when the team has no area: its backlog
   * configuration then fails with TF400499 (API-TEAM-17), a set-up problem, not an error.
   */
  teamBacklog(
    p: ProjectRef,
    team: string,
    settings: TeamSettings | undefined,
  ): Promise<TeamBacklogModel | undefined> {
    return this.backlogs.get(`${p.org}/${p.project}/${team}`.toLowerCase(), () =>
      withFeature(FEATURE, async () => {
        const model = await this.processModel(p);
        try {
          return buildTeamBacklog(
            await backlogConfiguration(this.gateway, p.org, p.project, team),
            settings,
            model,
          );
        } catch (e) {
          if (isAzdoError(e, "http") && e.status === 500 && /TF400499/.test(e.message))
            return undefined;
          throw e;
        }
      }),
    );
  }

  clear(): void {
    this.models.clear();
    this.backlogs.clear();
  }

  private async loadModel(p: ProjectRef): Promise<ProcessModel> {
    const categories = await typeCategories(this.gateway, p.org, p.project);
    try {
      const types = await processTypes(this.gateway, p.org, p.templateTypeId);
      return buildProcessModel({
        templateTypeId: p.templateTypeId,
        categories,
        processTypes: types,
      });
    } catch (e) {
      // Not verified whether a non-administrator can read the process API (002/FR-011):
      // fall back to the light project endpoint per type.
      if (!(e instanceof AzdoError) || e.kind !== "http" || (e.status !== 403 && e.status !== 404))
        throw e;
      const entries = await Promise.all(
        fallbackTypeNames(categories).map(
          async (name) => [name, await typeStates(this.gateway, p.org, p.project, name)] as const,
        ),
      );
      return buildProcessModel({
        templateTypeId: p.templateTypeId,
        categories,
        typeStates: Object.fromEntries(entries),
      });
    }
  }
}
