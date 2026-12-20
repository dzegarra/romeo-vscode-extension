import { useId, useState } from "react";
import type { SyncRow } from "../../plannerProtocol.ts";
import { Button } from "../Button/Button.tsx";
import { Progress } from "../Progress/Progress.tsx";
import s from "./SyncBar.module.css";

export interface SyncBarProps {
  /** The items whose dates differ from their PBIs': counted by type name, listed by "Show them". */
  items: readonly SyncRow[];
  /** The sync is writing: "Writing 37 of 180…" with Cancel. */
  progress?: { done: number; total: number };
  /** The sync was cancelled after this many items: said before the mismatches that are left. */
  stopped?: { done: number; total: number };
  onSync?: () => void;
  onCancel?: () => void;
}

/** The items of a sync: id, type, title and what changes. */
export function SyncList({ items }: { items: readonly SyncRow[] }) {
  return (
    <ul className={s.items}>
      {items.map((item) => (
        <li key={`${item.type}|${String(item.id)}`} className={s.item}>
          <span className={s.id}>#{item.id}</span>
          <span className={s.kind}>{item.type}</span>
          <span className={s.name}>{item.title}</span>
          <span className={s.change}>{item.text}</span>
        </li>
      ))}
    </ul>
  );
}

const plural = (count: number, word: string): string =>
  `${String(count)} ${word}${count === 1 ? "" : "s"}`;

/**
 * The bar under the header while the plan is unlocked: "3 Features and 1 Epic have dates that don't match
 * their PBIs", Show them (the list, old to new) and Sync dates (a confirmation first). While the sync
 * writes it says "Writing 37 of 180…" with a Cancel that stops after the current item. FR-004
 */
export function SyncBar({ items, progress, stopped, onSync, onCancel }: SyncBarProps) {
  const [listed, setListed] = useState(false);
  const listId = useId();
  if (progress) {
    return (
      <div className={s.bar} role="status">
        <div className={s.row}>
          <span className={s.text}>
            Writing {progress.done} of {progress.total}…
          </span>
          <Button variant="secondary" compact onClick={onCancel}>
            Cancel
          </Button>
        </div>
        <div className={s.progress}>
          <Progress
            done={progress.done}
            inProgress={0}
            total={progress.total}
            label={`${String(progress.done)} of ${String(progress.total)} written`}
          />
        </div>
      </div>
    );
  }
  const count = items.length;
  if (count === 0) return null;
  const byType = new Map<string, number>();
  for (const item of items) byType.set(item.type, (byType.get(item.type) ?? 0) + 1);
  const what = [...byType].map(([type, n]) => plural(n, type)).join(" and ");
  return (
    <div className={s.bar}>
      {stopped && (
        <span className={s.stopped} role="status">
          Cancelled after {stopped.done} of {stopped.total}.
        </span>
      )}
      <div className={s.row}>
        <span className={s.text}>
          {what} {count === 1 ? "has" : "have"} dates that don't match{" "}
          {count === 1 ? "its" : "their"} PBIs.
        </span>
        <div className={s.actions}>
          <Button
            variant="secondary"
            compact
            expanded={listed}
            controls={listId}
            onClick={() => setListed((v) => !v)}
          >
            Show them
          </Button>
          <Button variant="secondary" compact onClick={onSync}>
            Sync dates
          </Button>
        </div>
      </div>
      {listed && (
        <div id={listId} role="region" className={s.list} aria-label="Dates that do not match">
          <SyncList items={items} />
        </div>
      )}
    </div>
  );
}
