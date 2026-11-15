import { type MouseEvent, useEffect, useRef } from "react";
import {
  ClosedRow,
  SprintGroup,
  SprintTree,
  StatusSection,
  WorkItemCard,
} from "../components/index.ts";
import type { CardModel, GroupModel } from "../protocol.ts";
import { flashItem } from "../flash.ts";
import { markMenuTargets, NO_TARGET } from "../contextMenu.ts";
import { ensureTabStop, onTreeKey } from "./treeKeys.ts";
import { post } from "../vscode.ts";
import type { UiState } from "./App.tsx";

// The Work tab (010 T020): 004's sprint list, unchanged. Folds and selection live in the page's
// UI state, which App keeps with setState.

export interface WorkTabProps {
  groups: GroupModel[];
  ui: UiState;
  setUi: (change: (u: UiState) => Partial<UiState>) => void;
  open: (id: number) => void;
  /** A revealed item to scroll to and flash once it is drawn (research R8). */
  flashId?: number;
  onFlashed?: () => void;
}

export function WorkTab({ groups, ui, setUi, open, flashId, onFlashed }: WorkTabProps) {
  const tree = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!tree.current) return;
    ensureTabStop(tree.current);
    markMenuTargets(tree.current);
  });
  useEffect(() => {
    if (flashId !== undefined && tree.current && flashItem(flashId, tree.current)) onFlashed?.();
  }, [flashId, groups, ui, onFlashed]);

  const folded = (key: string, byDefault: boolean) => ui.folds[key] ?? byDefault;
  const toggle = (key: string, byDefault: boolean) => () =>
    setUi((u) => ({ folds: { ...u.folds, [key]: !(u.folds[key] ?? byDefault) } }));

  const card = (c: CardModel, level: number) => {
    const key = `card:${c.id}`;
    const expanded = ui.folds[key] === undefined ? undefined : !ui.folds[key];
    return (
      <WorkItemCard
        key={c.id}
        {...c}
        level={level}
        {...(expanded === undefined ? {} : { expanded })}
        selected={ui.selected === c.id}
        onToggle={() => {
          const allDone = (c.tasks ?? []).every(
            (t) => t.state.category === "Completed" || t.state.category === "Removed",
          );
          toggle(key, allDone)();
        }}
        onOpen={() => open(c.id)}
        onCopyLink={() => post({ type: "copyLink", id: c.id })}
        onSelectId={(id) => {
          // Listed: go there and select it; not listed: open it (Marker ids).
          if (flashItem(id)) setUi(() => ({ selected: id }));
          else open(id);
        }}
      />
    );
  };

  /** A click on a row opens its item (004/FR-012), unless it hit a fold toggle or a button. */
  const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("[data-toggle], button")) return;
    const row = target.closest<HTMLElement>("[data-id]");
    const id = Number(row?.dataset["id"]);
    if (id) open(id);
  };

  return (
    <div
      ref={tree}
      data-vscode-context={JSON.stringify(NO_TARGET)}
      onKeyDown={(e) => tree.current && onTreeKey(e.nativeEvent, tree.current, open)}
      onClick={onClick}
    >
      <SprintTree>
        {groups.map((g) => (
          <SprintGroup
            key={g.key}
            {...g.header}
            collapsed={folded(`group:${g.key}`, false)}
            onToggle={toggle(`group:${g.key}`, false)}
          >
            {g.sections.map((s) => {
              const k = `section:${g.key}:${s.category}`;
              return (
                <StatusSection
                  key={s.category}
                  category={s.category}
                  count={s.cards.length}
                  expanded={!folded(k, false)}
                  onToggle={toggle(k, false)}
                >
                  {s.cards.map((c) => card(c, 3))}
                </StatusSection>
              );
            })}
            {g.closed.length > 0 ? (
              <ClosedRow
                count={g.closed.length}
                expanded={!folded(`closed:${g.key}`, true)}
                onToggle={toggle(`closed:${g.key}`, true)}
              >
                {g.closed.map((c) => card(c, 3))}
              </ClosedRow>
            ) : null}
          </SprintGroup>
        ))}
      </SprintTree>
    </div>
  );
}

/**
 * The folds to open so that a work item is drawn: its group, its section or closed fold, and its
 * card when it is a task row inside one (010 reveal, research R8). Undefined when it is not listed.
 */
export function unfoldFor(
  groups: readonly GroupModel[],
  id: number,
): Record<string, boolean> | undefined {
  for (const g of groups) {
    const hit = (c: CardModel) => c.id === id || (c.tasks ?? []).some((t) => t.id === id);
    const cardFolds = (c: CardModel) => (c.id === id ? {} : { [`card:${c.id}`]: false });
    for (const s of g.sections) {
      const c = s.cards.find(hit);
      if (c)
        return {
          [`group:${g.key}`]: false,
          [`section:${g.key}:${s.category}`]: false,
          ...cardFolds(c),
        };
    }
    const c = g.closed.find(hit);
    if (c) return { [`group:${g.key}`]: false, [`closed:${g.key}`]: false, ...cardFolds(c) };
  }
  return undefined;
}
