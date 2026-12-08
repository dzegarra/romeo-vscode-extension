import type { WorkItemCard } from "../myWork/model";
import type { ProcessModel } from "../process/model";
import { firstInProgressState } from "../process/processModel";
import { prKey } from "../pullRequests/facts";
import { STATE_CHANGE_DATE } from "../myWork/fields";
import type { Known, PullRequestFact } from "./inputs";

// The finish verb (010 story 2, research R3): the user's item whose pull requests are merged and
// whose children are closed, still in a Proposed state or its type's first InProgress state. Past
// that state someone moved it on, and whose move comes next is a team's convention (constitution
// I). Anything unknown means no finish (FR-005, constitution II). An item moved after its last
// merge was sent back (a reopened bug): no finish either.

const CLOSED = new Set(["Completed", "Removed"]);

/**
 * The item changed state after its last merge: someone sent it back (a tester reopened a bug), so
 * the merged work is not the end of it. Unknown (no state change date, a merge with no date): false.
 */
export function movedAfterMerge(
  card: Pick<WorkItemCard, "fields">,
  prs: readonly PullRequestFact[],
): boolean {
  const raw = card.fields?.[STATE_CHANGE_DATE];
  const changed = typeof raw === "string" ? Date.parse(raw) : NaN;
  const merges = prs
    .filter((p) => p.status === "completed")
    .map((p) => Date.parse(p.closedAt ?? ""));
  if (Number.isNaN(changed) || merges.length === 0 || merges.some(Number.isNaN)) return false;
  return changed > Math.max(...merges);
}

export function isFinish(
  card: WorkItemCard,
  process: Pick<ProcessModel, "types">,
  linked: Known<Record<string, PullRequestFact>>,
): boolean {
  if (card.notAssignedToMe) return false;
  if (linked.status !== "known" || card.pullRequestRefs.length === 0) return false;

  // Every linked PR is known and completed; an abandoned one is no longer part of the work.
  const merged: PullRequestFact[] = [];
  for (const ref of card.pullRequestRefs) {
    const pr = linked.value[prKey(ref.repoId, ref.id)];
    if (!pr) return false;
    if (pr.status === "completed") merged.push(pr);
    else if (pr.status !== "abandoned") return false;
  }
  if (merged.length === 0 || movedAfterMerge(card, merged)) return false;

  if (card.unreadableChildren > 0) return false;
  if (!card.rows.every((r) => CLOSED.has(r.category))) return false;

  if (card.category === "Proposed") return true;
  if (card.category !== "InProgress") return false;
  const type = process.types.find((t) => t.name === card.type);
  const first = type && firstInProgressState(type);
  return first !== undefined && first.name === card.state;
}
