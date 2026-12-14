import { AzdoError, isAzdoError } from "../azdo/errors";
import { processTypes, typeStates } from "../azdo/endpoints/process";
import type { TeamSettings } from "../core/answers";
import { backlogConfiguration } from "../azdo/endpoints/work";
import { typeCategories, typeFields } from "../azdo/endpoints/wit";
import { currentFeature, withFeature } from "../azdo/feature";
import type { Gateway } from "../azdo/gateway";
import type { ProcessModel, TeamBacklogModel } from "../core/process/model";
import { buildProcessModel, fallbackTypeNames } from "../core/process/processModel";
import {
  applyStateCategories,
  parseStateCategories,
  type StateCategoryOverrides,
} from "../core/process/stateCategories";
import { applyStateColors, parseStateColors, type StateColors } from "../core/process/stateColors";
import { buildTeamBacklog } from "../core/process/teamBacklog";
import { QueryCache } from "./data/queryCache";

// The process model per project and the backlog model per team (002/FR-011): memory cache
// for 24 h, cleared by Refresh. Cold cost: process types + categories once per project, one
// backlog configuration per team (SC-003); team settings come from the team store (003).

/** The time process metadata is kept in memory (006). */
export const DAY_MS = 24 * 60 * 60 * 1000;
const FEATURE = "process model";

export interface ProjectRef {
  org: string;
  project: string;
  templateTypeId: string;
}

export class ProcessStore {
  private readonly models: QueryCache<ProcessModel>;
  private readonly backlogs: QueryCache<TeamBacklogModel | undefined>;
  private readonly activities: QueryCache<string[]>;
  /** Each model given out (as read, or recolored) and the one it comes from, for `recolor`. */
  private readonly origins = new WeakMap<
    ProcessModel,
    { pristine: ProcessModel; ref: ProjectRef }
  >();
  private lastColors: { raw: unknown; parsed: StateColors } | undefined;
  private lastCategories: { raw: unknown; parsed: StateCategoryOverrides } | undefined;

  constructor(
    private readonly gateway: Gateway,
    now: () => number = Date.now,
    /** The raw `romeo-azdo.states.colors` setting, read on each model read (never cached). */
    private readonly stateColors: () => unknown = () => undefined,
    /** The raw `romeo-azdo.states.categories` setting (039), read the same way. */
    private readonly stateCategories: () => unknown = () => undefined,
  ) {
    const hit = (name: string) =>
      gateway.log.cacheHit(currentFeature(), now(), { source: "memory", path: name });
    this.models = new QueryCache("process.models", DAY_MS, now, hit);
    this.backlogs = new QueryCache("process.backlogs", DAY_MS, now, hit);
    this.activities = new QueryCache("process.activities", DAY_MS, now, hit);
  }

  get cacheHits(): number {
    return this.models.hits + this.backlogs.hits;
  }

  /** The model with the user's state categories and colors; the cache holds it without them. */
  async processModel(p: ProjectRef): Promise<ProcessModel> {
    return this.adjusted(await this.cachedModel(p), p);
  }

  /**
   * A model this store gave, with the colors of the setting as it is now: never a request, and
   * never on top of earlier overrides (it starts again from the model as read), so a removed
   * override brings the original back. Works after the cache expired. Another model: as it is.
   */
  recolor(model: ProcessModel): ProcessModel {
    const origin = this.origins.get(model);
    return origin ? this.adjusted(origin.pristine, origin.ref) : model;
  }

  /** Categories first, then colors: a `states.colors` entry replaces the color a category gave (039). */
  private adjusted(pristine: ProcessModel, ref: ProjectRef): ProcessModel {
    const categories = this.stateCategories();
    const colors = this.stateColors();
    let out = pristine;
    if (categories !== undefined && categories !== null)
      out = applyStateCategories(out, this.parsedCategories(categories), ref.org, ref.project);
    if (colors !== undefined && colors !== null)
      out = applyStateColors(out, this.parsedColors(colors), ref.org, ref.project);
    const origin = { pristine, ref };
    this.origins.set(pristine, origin);
    this.origins.set(out, origin);
    return out;
  }

  private parsedColors(raw: unknown): StateColors {
    const last = this.lastColors;
    if (last && last.raw === raw) return last.parsed;
    const parsed = parseStateColors(raw);
    this.lastColors = { raw, parsed };
    return parsed;
  }

  private parsedCategories(raw: unknown): StateCategoryOverrides {
    const last = this.lastCategories;
    if (last && last.raw === raw) return last.parsed;
    const parsed = parseStateCategories(raw);
    this.lastCategories = { raw, parsed };
    return parsed;
  }

  private cachedModel(p: ProjectRef): Promise<ProcessModel> {
    return this.models.get(p.org, `${p.org}/${p.project}`.toLowerCase(), () =>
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
    return this.backlogs.get(p.org, `${p.org}/${p.project}/${team}`.toLowerCase(), () =>
      withFeature(FEATURE, async () => {
        // The backlog is cached: build it from the model without the user's colors.
        const model = await this.cachedModel(p);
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

  /**
   * The allowed values of a task type's activity field (the Activity role, API-PROCX-27), once per project and
   * kept with the process. `[]` when the field has no list (CMMI's Activity answers `[]`).
   */
  activityValues(p: ProjectRef, type: string, field: string): Promise<string[]> {
    return this.activities.get(p.org, `${p.org}/${p.project}/${type}/${field}`.toLowerCase(), () =>
      withFeature(FEATURE, async () => {
        const fields = await typeFields(this.gateway, p.org, p.project, type);
        return fields.find((f) => f.referenceName === field)?.allowedValues ?? [];
      }),
    );
  }

  clear(): void {
    this.models.clear();
    this.backlogs.clear();
    this.activities.clear();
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
