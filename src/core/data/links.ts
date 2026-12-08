import type { Relation } from "../links/model";
import { targetId } from "../links/parseRelations";
import type { LinkRow } from "./types";

// Link rows (036/FR-010): from an item's relations and from the reporting links answer (API-WI-7).

export const linkKey = (org: string, source: number, type: string, target: number) =>
  `${org}:${source}:${type}:${target}`;

const link = (org: string, source: number, type: string, target: number): LinkRow => ({
  key: linkKey(org, source, type, target),
  source,
  target,
  type,
});

/** Work item links only: other relations (artifact, hyperlink…) have no work item target. */
export function linksFromRelations(
  org: string,
  source: number,
  relations: readonly Relation[] | undefined,
): LinkRow[] {
  const rows: LinkRow[] = [];
  for (const r of relations ?? []) {
    if (r.rel === "ArtifactLink") continue;
    const target = targetId(r.url);
    if (target !== undefined) rows.push(link(org, source, r.rel, target));
  }
  return rows;
}

export interface ReportedLink {
  source: number;
  target: number;
  /** Link type with direction (`attributes.linkType`). */
  rel: string;
  isActive: boolean;
}

export function applyReported(
  org: string,
  entries: readonly ReportedLink[],
): { add: LinkRow[]; remove: string[] } {
  const add: LinkRow[] = [];
  const remove: string[] = [];
  for (const e of entries) {
    if (e.isActive) add.push(link(org, e.source, e.rel, e.target));
    else remove.push(linkKey(org, e.source, e.rel, e.target));
  }
  return { add, remove };
}
