// Move to another release (Feature or Epic card) and Split into another release (Feature card) in the Release planner
// (041/FR-001): the keys of `data-vscode-context` the card writes and the entries of package.json (checked against
// these by the catalogue test).
// Pure; the host checks the lock and the plan again (constitution III).

export const MOVE_TO_RELEASE_COMMAND = "romeo-azdo.planner.moveToRelease";
export const MOVE_TO_RELEASE_TITLE = "Move to another release…";
export const SPLIT_TO_RELEASE_COMMAND = "romeo-azdo.planner.splitToRelease";
export const SPLIT_TO_RELEASE_TITLE = "Split into another release…";

/** A Feature (`card`) or an Epic (`group`). */
export type ReleaseCardLevel = "card" | "group";

/** The Release planner only (its `viewType`); not the Capacity planner. */
export const moveToReleaseWhen = (): string =>
  "webviewId == 'romeo-azdo.planner' && plannerParent && planEditing && !plannerFinished";

/** Card-level cards only: an Epic is not split as a whole. */
export const splitToReleaseWhen = (): string =>
  "webviewId == 'romeo-azdo.planner' && plannerParent == 'card' && planEditing && !plannerFinished";

/** The context of a card: the command acts on this card alone, whatever is picked. */
export function releaseMenuContext(
  card: { id: number; level: ReleaseCardLevel; finished: boolean },
  planEditing: boolean,
): Record<string, unknown> {
  return {
    plannerParent: card.level,
    plannerParentId: card.id,
    plannerFinished: card.finished,
    planEditing,
  };
}

/** The card a command was run on; undefined when it did not come from an editable, unfinished one. */
export function parseReleaseTarget(
  argument: unknown,
): { id: number; level: ReleaseCardLevel } | undefined {
  if (typeof argument !== "object" || argument === null) return undefined;
  const { plannerParent, plannerParentId, plannerFinished, planEditing } = argument as Record<
    string,
    unknown
  >;
  if (planEditing !== true || plannerFinished !== false) return undefined;
  if (plannerParent !== "card" && plannerParent !== "group") return undefined;
  if (typeof plannerParentId !== "number" || !Number.isSafeInteger(plannerParentId))
    return undefined;
  return plannerParentId > 0 ? { id: plannerParentId, level: plannerParent } : undefined;
}

/** The parts of package.json this menu owns, in the shape of `packageMenus` of the catalogue. */
export function releasePackageMenus(): {
  commands: { command: string; title: string; category: string }[];
  palette: { command: string; when: string }[];
  context: { command: string; when: string; group: string }[];
} {
  return {
    commands: [
      { command: MOVE_TO_RELEASE_COMMAND, title: MOVE_TO_RELEASE_TITLE, category: "Romeo" },
      { command: SPLIT_TO_RELEASE_COMMAND, title: SPLIT_TO_RELEASE_TITLE, category: "Romeo" },
    ],
    palette: [
      { command: MOVE_TO_RELEASE_COMMAND, when: "false" },
      { command: SPLIT_TO_RELEASE_COMMAND, when: "false" },
    ],
    context: [
      { command: MOVE_TO_RELEASE_COMMAND, when: moveToReleaseWhen(), group: "planner_card@2" },
      { command: SPLIT_TO_RELEASE_COMMAND, when: splitToReleaseWhen(), group: "planner_card@3" },
    ],
  };
}
