// What both planner pages say over the board (059): the hint of a drag on a locked plan and the message of a move
// written without a dialog. Both lie over the page: neither moves the board.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { LockedHint } from "../components/LockedHint/LockedHint.tsx";
import { Toast } from "../components/Toast/Toast.tsx";
import type { PlannerWrite } from "./usePlannerWrite.ts";

export interface LockedHintState {
  /** Where the pointer was; the same object until the next drag, so the hint's time does not restart. */
  point: { x: number; y: number } | null;
  show: (point: { x: number; y: number }) => void;
  close: () => void;
}

/** The hint of the page: any change between locked and unlocked closes it. */
export function useLockedHint(locked: boolean): LockedHintState {
  const [point, setPoint] = useState<LockedHintState["point"]>(null);
  useEffect(() => setPoint(null), [locked]);
  const close = useCallback(() => setPoint(null), []);
  return { point, show: setPoint, close };
}

/** Draw it next to the page's footer: the message stands above it. */
export function PlannerNotes({ write, hint }: { write: PlannerWrite; hint: LockedHintState }) {
  const { moved } = write;
  const mark = useRef<HTMLSpanElement>(null);
  const [footer, setFooter] = useState(0);
  // The footer can wrap to two lines: its height is read while the message shows.
  useLayoutEffect(() => {
    const el = mark.current?.parentElement?.querySelector<HTMLElement>(":scope > footer");
    if (!moved || !el) return undefined;
    const measure = (): void => setFooter(el.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [moved]);
  return (
    <>
      <span ref={mark} hidden />
      <LockedHint
        point={hint.point}
        open={hint.point !== null}
        onEdit={() => write.setLocked(false)}
        onClose={hint.close}
      />
      <Toast
        toast={
          moved
            ? { id: moved.group, message: `Moved #${String(moved.id)} to ${moved.sprint}` }
            : null
        }
        onUndo={() => {
          if (moved) write.undo(moved.group);
        }}
        onDismiss={write.dismissMoved}
        offset={`calc(${String(footer)}px + var(--space-2))`}
      />
    </>
  );
}
