/**
 * Relations of a work item as the planner edits them: which relation, by the work item it points to, and the JSON patch
 * operations that remove one (by its index in a FRESH read) and add another. Pure. Rules PLANNER-83 to PLANNER-86
 */

export const REL_RELATED = "System.LinkTypes.Related";
/** The other item is the PARENT of this one (a child"s relation to its Epic or Feature) */
export const REL_PARENT = "System.LinkTypes.Hierarchy-Reverse";
/** The other item is a predecessor of this one */
export const REL_PREDECESSOR = "System.LinkTypes.Dependency-Reverse";
/** The other item is a successor of this one */
export const REL_SUCCESSOR = "System.LinkTypes.Dependency-Forward";
/** This item is a duplicate of the other one ("Duplicate Of") */
export const REL_DUPLICATE_OF = "System.LinkTypes.Duplicate-Reverse";

/** A relation by what it points to */
export interface RelRef {
  rel: string;
  id: number;
}

/** Something to remove from the relations of one work item and something to add, in one PATCH */
export interface RelationEdit {
  remove?: RelRef;
  add?: RelRef;
}

/** The relations of a work item read right before a write: the indexes are only good at this revision */
export interface FreshRelations {
  id: number;
  rev: number;
  /** `https://dev.azure.com/org/<project id>/_apis/wit/workItems`: where the URL of a relation to another item starts */
  base: string;
  relations: { rel: string; url: string }[];
}

/** The id a relation URL points to */
export function relationTarget(url: string): number | undefined {
  const id = Number(/\/workItems\/(\d+)$/i.exec(url)?.[1]);
  return Number.isNaN(id) ? undefined : id;
}

export const hasRelation = (fresh: FreshRelations, ref: RelRef): boolean =>
  fresh.relations.some(
    (relation) => relation.rel === ref.rel && relationTarget(relation.url) === ref.id,
  );

/** A JSON patch operation of the relations */
export interface RelationOp {
  op: "add" | "remove";
  path: string;
  value?: unknown;
}

// Rule PLANNER-83
/**
 * The operations of an edit against fresh relations: the removal by INDEX (`/relations/3`) first, then the addition at
 * the end (`/relations/-`). The patch goes with `test /rev` = the revision of the read, so an index that moved fails the
 * write instead of removing another link. An error when the relation to remove is not there any more, or the one to add
 * is already
 */
export function relationOps(
  fresh: FreshRelations,
  edit: RelationEdit,
): { ops: RelationOp[] } | { error: string } {
  const ops: RelationOp[] = [];
  if (edit.remove) {
    const { rel, id } = edit.remove;
    const index = fresh.relations.findIndex(
      (relation) => relation.rel === rel && relationTarget(relation.url) === id,
    );
    if (index < 0) {
      return {
        error: `#${String(fresh.id)} has no such link to #${String(id)} any more: refresh the plan.`,
      };
    }
    ops.push({ op: "remove", path: `/relations/${String(index)}` });
  }
  if (edit.add) {
    if (hasRelation(fresh, edit.add)) {
      return { error: `#${String(fresh.id)} already has that link to #${String(edit.add.id)}.` };
    }
    ops.push({
      op: "add",
      path: "/relations/-",
      value: { rel: edit.add.rel, url: `${fresh.base}/${String(edit.add.id)}` },
    });
  }
  return { ops };
}
