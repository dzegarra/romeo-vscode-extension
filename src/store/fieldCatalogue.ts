// A project's fields (API-WI-14) and each work item type's fields (API-PROCX-20), kept an hour: one copy for the
// date fields (033/FR-001) and the board filters (062/FR-007, FR-026). A failed read rejects and is not kept, so
// "no such field" is never taken from a read that did not happen, and the next ask reads again.
import {
  projectFields,
  typeFields,
  type ProjectField,
  type TypeFieldInfo,
} from "../azdo/endpoints/wit";
import { currentFeature } from "../azdo/feature";
import type { Gateway } from "../azdo/gateway";
import { QueryCache } from "./data/queryCache";

const HOUR_MS = 60 * 60 * 1000;

export class FieldCatalogue {
  private readonly ofProject: QueryCache<ProjectField[]>;
  private readonly ofType: QueryCache<TypeFieldInfo[]>;

  constructor(
    private readonly gateway: Gateway,
    now: () => number = Date.now,
  ) {
    const hit = (name: string) =>
      gateway.log.cacheHit(currentFeature(), now(), { source: "memory", path: name });
    this.ofProject = new QueryCache("fields.project", HOUR_MS, now, hit);
    this.ofType = new QueryCache("fields.type", HOUR_MS, now, hit);
  }

  /** The project's fields: reference name, label, kind, picklist or not. */
  projectFields(org: string, project: string): Promise<ProjectField[]> {
    return this.ofProject.get(org, project.toLowerCase(), () =>
      projectFields(this.gateway, org, project),
    );
  }

  /** The fields of one type of the project, with their allowed values. */
  typeFields(org: string, project: string, type: string): Promise<TypeFieldInfo[]> {
    return this.ofType.get(org, `${project}/${type}`.toLowerCase(), () =>
      typeFields(this.gateway, org, project, type),
    );
  }

  /** Forgets everything kept (the Refresh button). */
  clear(): void {
    this.ofProject.clear();
    this.ofType.clear();
  }
}
