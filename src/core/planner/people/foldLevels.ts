// Fold and unfold one level of the Capacity planner's rows (the corner of its board). Three levels, inside out: rows
// that show all their cards, then the groups inside a section, then the sections. Only what is on the board and in
// view counts: nothing inside a folded group or a hidden list is a level. Pure.

export interface FoldLane {
  key: string;
  /** Closed, the row hides cards. */
  hides: boolean;
}

export interface FoldGroup {
  /** A section holds the groups after it, up to the next section. */
  section?: boolean | undefined;
  /** Its key in the folds; none: it does not fold. */
  fold?: string | null | undefined;
  /** Its rows show only while this key is revealed. */
  reveal?: string | undefined;
  lanes: readonly FoldLane[];
}

type Keys = Readonly<Record<string, unknown>>;

export interface FoldState {
  folds: Keys;
  /** The rows shown with all their cards. */
  openRows: Keys;
  revealed: Keys;
}

/** What one press changes: the rows to close or open, or the folds to add or remove. */
export interface FoldStep {
  kind: "rows" | "folds";
  keys: string[];
}

/** What is on the board: the rows, the folded and unfolded groups and sections. */
function view(groups: readonly FoldGroup[], { folds, revealed }: FoldState) {
  const lanes: FoldLane[] = [];
  const open = { section: [] as string[], group: [] as string[] };
  const folded = { section: [] as string[], group: [] as string[] };
  let hiding = false;
  for (const group of groups) {
    if (group.section) hiding = false;
    else if (hiding) continue;
    const level = group.section ? "section" : "group";
    if (typeof group.fold === "string") {
      if (group.fold in folds) {
        folded[level].push(group.fold);
        if (group.section) hiding = true;
        continue;
      }
      open[level].push(group.fold);
    }
    if (group.reveal !== undefined && !(group.reveal in revealed)) continue;
    lanes.push(...group.lanes);
  }
  return { lanes, open, folded };
}

const step = (kind: FoldStep["kind"], keys: string[]): FoldStep | undefined =>
  keys.length > 0 ? { kind, keys } : undefined;

/** The next fold: the open rows, else the open groups, else the open sections; none: nothing to fold. */
export function foldStep(groups: readonly FoldGroup[], state: FoldState): FoldStep | undefined {
  const { lanes, open } = view(groups, state);
  return (
    step(
      "rows",
      lanes.filter((l) => l.key in state.openRows).map((l) => l.key),
    ) ??
    step("folds", open.group) ??
    step("folds", open.section)
  );
}

/** The next unfold: the folded sections, else the folded groups, else the rows that hide cards. */
export function unfoldStep(groups: readonly FoldGroup[], state: FoldState): FoldStep | undefined {
  const { lanes, folded } = view(groups, state);
  return (
    step("folds", folded.section) ??
    step("folds", folded.group) ??
    step(
      "rows",
      lanes.filter((l) => l.hides && !(l.key in state.openRows)).map((l) => l.key),
    )
  );
}

/** One level of people, open or closed: what a press on each button does; none: it is disabled. */
export function peopleSteps(
  people: readonly string[],
  open: Keys,
): { fold: string[] | undefined; unfold: string[] | undefined } {
  return {
    fold: people.some((id) => id in open) ? [] : undefined,
    unfold: people.some((id) => !(id in open)) ? [...people] : undefined,
  };
}
