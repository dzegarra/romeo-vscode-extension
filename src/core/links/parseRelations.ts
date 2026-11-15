import { parseArtifactLink } from "./devLinks";
import type { Relation, WorkItemLinks } from "./model";

// Relations by reference name (005/FR-001, API-PROC-10); the target id is the end of the
// relation URL (FR-002). Anything else is ignored (constitution II).

const TARGET = /\/workItems\/(\d+)$/i;

export function targetId(url: string): number | undefined {
  const m = TARGET.exec(url);
  return m ? Number(m[1]) : undefined;
}

export function parseRelations(relations: readonly Relation[] | undefined): WorkItemLinks {
  const links: WorkItemLinks = {
    children: [],
    predecessors: [],
    successors: [],
    related: [],
    duplicates: [],
    development: [],
  };
  for (const r of relations ?? []) {
    if (r.rel === "ArtifactLink") {
      const name = typeof r.attributes?.name === "string" ? r.attributes.name : undefined;
      links.development.push(parseArtifactLink(r.url, name));
      continue;
    }
    const id = targetId(r.url);
    if (id === undefined) continue;
    switch (r.rel) {
      case "System.LinkTypes.Hierarchy-Reverse":
        links.parent = id;
        break;
      case "System.LinkTypes.Hierarchy-Forward":
        links.children.push(id);
        break;
      case "System.LinkTypes.Dependency-Reverse":
        links.predecessors.push(id);
        break;
      case "System.LinkTypes.Dependency-Forward":
        links.successors.push(id);
        break;
      case "System.LinkTypes.Related":
        links.related.push(id);
        break;
      case "System.LinkTypes.Duplicate-Reverse":
        links.duplicateOf = id;
        break;
      case "System.LinkTypes.Duplicate-Forward":
        links.duplicates.push(id);
        break;
      default:
        break; // other link types (tests, affects…) are not used in phase one
    }
  }
  for (const k of ["children", "predecessors", "successors", "related", "duplicates"] as const)
    links[k].sort((a, b) => a - b);
  return links;
}
