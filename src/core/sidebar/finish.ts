import type { WorkItemCard } from "../myWork/model";
import type { ProcessModel } from "../process/model";
import { firstInProgressState } from "../process/processModel";
import { prKey } from "../pullRequests/facts";
import type { Known, PullRequestFact } from "./inputs";

// The finish verb (010 story 2, research R3): the user's item whose pull requests are merged and
// whose children are closed, still in a Proposed state or its type's first InProgress state. Past
// that state someone moved it on, and whose move comes next is a team's convention (constitution
// I). Anything unknown means no finish (FR-005, constitution II).

const CLOSED = new Set(["Completed", "Removed"]);

export function isFinish(
  card: WorkItemCard,
  process: Pick<ProcessModel, "types">,
  linked: Known<Record<string, PullRequestFact>>,
): boolean {
  if (card.notAssignedToMe) return false;
  if (linked.status !== "known" || card.pullRequestRefs.length === 0) return false;

  // Every linked PR is known and completed; an abandoned one is no longer part of the work.
  let merged = 0;
  for (const ref of card.pullRequestRefs) {
    const pr = linked.value[prKey(ref.repoId, ref.id)];
    if (!pr) return false;
    if (pr.status === "completed") merged++;
    else if (pr.status !== "abandoned") return false;
  }
  if (merged === 0) return false;

  if (card.unreadableChildren > 0) return false;
  if (!card.rows.every((r) => CLOSED.has(r.category))) return false;

  if (card.category === "Proposed") return true;
  if (card.category !== "InProgress") return false;
  const type = process.types.find((t) => t.name === card.type);
  const first = type && firstInProgressState(type);
  return first !== undefined && first.name === card.state;
}
