import { useEffect, useId, useRef, useState } from "react";
import type { SyncRow } from "../../plannerProtocol.ts";
import { Button } from "../Button/Button.tsx";
import { PopoverPanel } from "../PopoverPanel/PopoverPanel.tsx";
import { Progress } from "../Progress/Progress.tsx";
import { SyncList } from "./SyncList.tsx";
import s from "./SyncDates.module.css";

export interface SyncDatesProps {
  /** The items whose dates differ from their PBIs': counted on the button, listed in the popover. */
  items: readonly SyncRow[];
  /** The sync is writing: "Writing 37 of 180…" with Cancel. */
  progress?: { done: number; total: number };
  /** The sync was cancelled after this many items: said above the mismatches that are left. */
  stopped?: { done: number; total: number };
  /** "Sync dates": the page asks for confirmation before anything is written. */
  onSync?: () => void;
  onCancel?: () => void;
}

const plural = (count: number, word: string): string =>
  `${String(count)} ${word}${count === 1 ? "" : "s"}`;

/**
 * The header button "3 dates to sync" and its popover: the count by type, the list (old to new) and Sync
 * dates. While the sync writes, the popover opens with "Writing 37 of 180…" and Cancel. Renders nothing
 * with no dates and no write. 033/FR-004, 059/FR-007
 */
export function SyncDates({ items, progress, stopped, onSync, onCancel }: SyncDatesProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const writing = progress !== undefined;
  const shown = writing || items.length > 0;
  // The write starts after the confirmation closed the popover: open it, so Cancel is in sight.
  useEffect(() => {
    if (writing) setOpen(true);
  }, [writing]);
  // Dates that come back later do not come back open.
  useEffect(() => {
    if (!shown) setOpen(false);
  }, [shown]);
  if (!shown) return null;
  // A write whose list is already empty still counts what it writes.
  const count = items.length || (progress?.total ?? 0);
  const byType = new Map<string, number>();
  for (const item of items) byType.set(item.type, (byType.get(item.type) ?? 0) + 1);
  const what = [...byType].map(([type, n]) => plural(n, type)).join(" and ");
  return (
    <>
      <Button
        ref={trigger}
        variant="secondary"
        compact
        icon="calendar"
        haspopup="dialog"
        expanded={open}
        {...(open ? { controls: panelId } : {})}
        onClick={() => setOpen((v) => !v)}
      >
        {plural(count, "date")} to sync
      </Button>
      <PopoverPanel
        open={open}
        onOpenChange={setOpen}
        anchor={trigger}
        id={panelId}
        label="Dates to sync"
        align="end"
        className={s.panel}
        {...(progress
          ? {}
          : {
              header: (
                <div className={s.header}>
                  {stopped && (
                    <span className={s.stopped} role="status">
                      Cancelled after {stopped.done} of {stopped.total}.
                    </span>
                  )}
                  <b>
                    {what} {items.length === 1 ? "has" : "have"} dates that don't match{" "}
                    {items.length === 1 ? "its" : "their"} PBIs
                  </b>
                </div>
              ),
              footer: (
                <div className={s.footer}>
                  <Button
                    variant="primary"
                    compact
                    onClick={() => {
                      setOpen(false);
                      onSync?.();
                    }}
                  >
                    Sync dates
                  </Button>
                </div>
              ),
            })}
      >
        {progress ? (
          <div className={s.writing} role="status">
            <div className={s.row}>
              <span>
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
        ) : (
          <SyncList items={items} />
        )}
      </PopoverPanel>
    </>
  );
}
