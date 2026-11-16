import type { PolicyConfiguration, PullRequestAnswer } from "../answers";
import type { WorkItemCard } from "../myWork/model";

// Completing a pull request (008 story 3, FR-004): pure. Which merge strategies the target allows,
// the defaults of the options, the open-children warning and the text of the effects.

/** The "Require a merge strategy" policy type (API-PR-10). */
export const MERGE_STRATEGY_POLICY = "fa4e907d-c16b-4a4c-9dfa-4916e5d171ab";

export type MergeStrategy = "squash" | "noFastForward" | "rebase" | "rebaseMerge";
export const ALL_STRATEGIES: readonly MergeStrategy[] = [
  "squash",
  "noFastForward",
  "rebase",
  "rebaseMerge",
];

export const STRATEGY_LABEL: Record<MergeStrategy, string> = {
  squash: "Squash merge",
  noFastForward: "Merge (no fast-forward)",
  rebase: "Rebase and fast-forward",
  rebaseMerge: "Semi-linear merge",
};

const SETTING: Record<
  MergeStrategy,
  "allowSquash" | "allowNoFastForward" | "allowRebase" | "allowRebaseMerge"
> = {
  squash: "allowSquash",
  noFastForward: "allowNoFastForward",
  rebase: "allowRebase",
  rebaseMerge: "allowRebaseMerge",
};

const same = (a: string | undefined | null, b: string) =>
  (a ?? "").toLowerCase() === b.toLowerCase();

function applies(
  p: PolicyConfiguration,
  repoId: string,
  targetRef: string,
  defaultRef: string | undefined,
): boolean {
  return (p.settings.scope ?? []).some((s) => {
    if (s.repositoryId && !same(s.repositoryId, repoId)) return false;
    const kind = (s.matchKind ?? "exact").toLowerCase();
    if (kind === "defaultbranch") return defaultRef !== undefined && same(defaultRef, targetRef);
    if (!s.refName) return false;
    return kind === "prefix"
      ? targetRef.toLowerCase().startsWith(s.refName.toLowerCase())
      : same(s.refName, targetRef);
  });
}

/**
 * The strategies the target branch allows (API-PR-10): the union of the enabled merge-strategy
 * policies that apply to it; none apply, all four. A strategy a policy does not name is not allowed.
 */
export function allowedStrategies(
  policies: readonly PolicyConfiguration[],
  repoId: string,
  targetRef: string,
  defaultRef?: string,
): MergeStrategy[] {
  const hits = policies.filter(
    (p) =>
      p.isEnabled &&
      p.type.id.toLowerCase() === MERGE_STRATEGY_POLICY &&
      applies(p, repoId, targetRef, defaultRef),
  );
  if (hits.length === 0) return [...ALL_STRATEGIES];
  return ALL_STRATEGIES.filter((s) => hits.some((p) => p.settings[SETTING[s]] === true));
}

/** The strategies in the order of the quick pick: the one the PR already asked for first. */
export function strategyOrder(
  allowed: readonly MergeStrategy[],
  pr: Pick<PullRequestAnswer, "completionOptions">,
): MergeStrategy[] {
  const asked = pr.completionOptions?.mergeStrategy;
  const first = allowed.find((s) => s === asked);
  return first ? [first, ...allowed.filter((s) => s !== first)] : [...allowed];
}

export interface CompleteOptions {
  strategy: MergeStrategy;
  deleteSourceBranch: boolean;
  completeWorkItems: boolean;
}

/** Defaults of step 2: delete when the PR asked for it, or the source is not the default branch. */
export function optionDefaults(
  pr: Pick<PullRequestAnswer, "completionOptions" | "sourceRefName">,
  defaultRef: string | undefined,
): Pick<CompleteOptions, "deleteSourceBranch" | "completeWorkItems"> {
  const asked = pr.completionOptions?.deleteSourceBranch;
  return {
    deleteSourceBranch: asked ?? !same(defaultRef, pr.sourceRefName),
    completeWorkItems: false,
  };
}

/** A linked item with open children in the sprint list (API-PR-6: it is closed anyway). */
export interface OpenChildren {
  id: number;
  open: number;
}

const OPEN = new Set(["Proposed", "InProgress"]);

/**
 * The linked items whose rows in the list still have open tasks. An item not in the list says
 * nothing about it (constitution II); `unlisted` are the ids the note must be general about.
 */
export function openChildren(
  itemIds: readonly number[],
  cards: readonly Pick<WorkItemCard, "id" | "rows">[],
): { withOpen: OpenChildren[]; unlisted: number[] } {
  const withOpen: OpenChildren[] = [];
  const unlisted: number[] = [];
  for (const id of itemIds) {
    const card = cards.find((c) => c.id === id);
    if (!card) {
      unlisted.push(id);
      continue;
    }
    const open = card.rows.filter((r) => OPEN.has(r.category)).length;
    if (open > 0) withOpen.push({ id, open });
  }
  return { withOpen, unlisted };
}

/** The warning items of step 2, shown when "Complete linked work items" is picked. */
export function openChildrenWarnings(c: {
  withOpen: OpenChildren[];
  unlisted: number[];
}): string[] {
  const lines = c.withOpen.map(
    (w) =>
      `#${w.id} has ${w.open} open ${w.open === 1 ? "task" : "tasks"}; Azure DevOps will close it anyway`,
  );
  if (c.unlisted.length > 0)
    lines.push(
      `${c.unlisted.map((i) => `#${i}`).join(", ")} ${c.unlisted.length === 1 ? "is" : "are"} not in your list: open tasks are not checked`,
    );
  return lines;
}

/** The one line of step 3: every effect of the write (constitution III). */
export function completeEffects(
  pr: Pick<PullRequestAnswer, "pullRequestId" | "sourceRefName" | "targetRefName">,
  o: CompleteOptions,
  itemIds: readonly number[],
  auto: boolean,
): string {
  const branch = (r: string) => r.replace(/^refs\/heads\//, "");
  const verb = auto ? "When policies pass, " : "";
  const merge = `${verb}${auto ? STRATEGY_LABEL[o.strategy].toLowerCase() : STRATEGY_LABEL[o.strategy]} !${pr.pullRequestId} into ${branch(pr.targetRefName)}`;
  const parts = [merge];
  if (o.deleteSourceBranch) parts.push(`delete ${branch(pr.sourceRefName)}`);
  if (o.completeWorkItems && itemIds.length > 0)
    parts.push(`close ${itemIds.map((i) => `#${i}`).join(", ")}`);
  return parts.join(", ");
}

/** The body of the completing `PATCH` (API-PR-6, API-PR-10). */
export function completionOptions(o: CompleteOptions) {
  return {
    mergeStrategy: o.strategy,
    deleteSourceBranch: o.deleteSourceBranch,
    transitionWorkItems: o.completeWorkItems,
  };
}
