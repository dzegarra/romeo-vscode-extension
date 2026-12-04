// Board blocks of the Glossary (030/FR-007): one block per visible backlog level of a team,
// columns with the state each work item type takes there. Pure; the store does the reads.

import type { BacklogLevel } from "../process/model";
import { sameName } from "../process/names";
import type { BoardBlock, BoardColumn } from "./model";

/** A board of the team (same shape as the endpoint's `BoardRef`; core never imports azdo). */
export interface BoardRefInput {
  id: string;
  name: string;
}

/** A column as the board endpoint answers it (`BoardColumnInput`). */
export interface BoardColumnInput {
  name: string;
  columnType: string;
  isSplit: boolean;
  stateMappings: Record<string, string>;
}

/** What the store got for one board: the columns, or a failed read (400 API-PROCX-15, 500 TF400499). */
export type BoardRead = { ok: true; columns: BoardColumnInput[] } | { ok: false };

const KINDS: readonly BoardColumn["kind"][] = ["incoming", "inProgress", "outgoing"];

function column(c: BoardColumnInput): BoardColumn {
  const kind = KINDS.find((k) => k === c.columnType) ?? "inProgress";
  return { name: c.name, kind, split: c.isSplit, states: { ...c.stateMappings } };
}

/**
 * Blocks of one team in level order (`levels` is `TeamBacklogModel.levels`: portfolio highest
 * first, then requirement, then task). Hidden levels and levels without a board are left out.
 * A board whose read failed gives `{ team, board, error: true }`. `reads` is keyed by board id.
 */
export function buildBoardBlocks(
  team: string,
  levels: readonly BacklogLevel[],
  refs: readonly BoardRefInput[],
  reads: Readonly<Record<string, BoardRead>>,
): BoardBlock[] {
  return levels.flatMap<BoardBlock>((l) => {
    if (l.hidden) return [];
    const ref = refs.find((r) => sameName(r.name, l.name));
    if (!ref) return [];
    const read = reads[ref.id];
    if (!read?.ok) return [{ team, board: ref.name, error: true }];
    return [{ team, board: ref.name, columns: read.columns.map(column) }];
  });
}

/** The team's board list itself failed (500 TF400499, no team field): one error block. */
export function failedTeamBlock(team: string): BoardBlock {
  return { team, board: "", error: true };
}
