import { useEffect, type ReactElement } from "react";
import { cx } from "../cx.ts";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import type { StateInfo, TypeInfo } from "../types.ts";
import { HoverPopover } from "./Popover.tsx";
import s from "./Popover.module.css";

// The hover cards of the work items a pull request card links to (canvas v208): the "+N" list of
// the items past the first two, and the card of an item the page does not hold (still being read,
// the read failed, deleted or out of reach).

/** A work item the page holds, as the PR card's head and the "+N" list draw it. */
export interface MoreItem {
  id: number;
  title: string;
  type: TypeInfo;
  state: StateInfo;
}

/** One line of the list: a row the page does not hold is drawn from its id alone. */
export type MoreEntry = MoreItem | { id: number; missing: "reading" | "failed" | "unavailable" };

const NEUTRAL: TypeInfo = { name: "Work item", color: "var(--fg-muted)", icon: "" };

function More({ items, onOpen }: { items: readonly MoreEntry[]; onOpen?: (id: number) => void }) {
  return (
    <>
      <span className={s.moreCaption}>{items.length} more linked work items</span>
      <ul className={s.moreList} data-more-linked="">
        {items.map((it) => (
          <li key={it.id}>
            <button /* style-ok: whole-card button */
              type="button"
              className={s.moreRow}
              data-more-row={it.id}
              title={`Show #${String(it.id)} in the Details panel`}
              onClick={() => onOpen?.(it.id)}
            >
              {"missing" in it ? (
                <>
                  <RefBadge kind="item" id={it.id} size="sm" type={NEUTRAL} />
                  <span className={s.moreTitle} />
                  <span className={s.moreState}>
                    {it.missing === "unavailable" ? "Not available" : ""}
                  </span>
                </>
              ) : (
                <>
                  <RefBadge
                    kind="item"
                    id={it.id}
                    size="sm"
                    type={it.type}
                    category={it.state.category}
                    stateName={it.state.name}
                  />
                  <span className={s.moreTitle}>{it.title}</span>
                  <span className={s.moreState}>{it.state.name}</span>
                </>
              )}
            </button>
          </li>
        ))}
      </ul>
      <span className={s.hint}>Click a line to open it in the Details panel</span>
    </>
  );
}

export interface MoreLinkedProps {
  items: readonly MoreEntry[];
  onOpen?: (id: number) => void;
  /** The list is open: the pill draws its open look. */
  onOpenChange?: (open: boolean) => void;
  /** The pill (a button). */
  children: ReactElement;
  /** Draws the list open (stories, canvas). */
  open?: boolean;
}

/** The "+N" list: opens on hover or keyboard focus after the default delay, and on click. */
export function MoreLinkedHover({ items, onOpen, onOpenChange, children, open }: MoreLinkedProps) {
  return (
    <HoverPopover
      label={`${items.length} more linked work items`}
      content={<More items={items} {...(onOpen ? { onOpen } : {})} />}
      fill
      minWidth={0}
      openOnFocus
      openOnClick
      {...(onOpenChange ? { onOpenChange } : {})}
      {...(open ? { open } : {})}
    >
      <span className={s.trigger} data-hover-trigger="more">
        {children}
      </span>
    </HoverPopover>
  );
}

function Missing({
  id,
  status,
  onRead,
}: {
  id: number;
  status: "reading" | "failed" | "unavailable";
  onRead?: (id: number) => void;
}) {
  // The card opened: one read of this item (the host keeps what it holds and reads a failed one again).
  useEffect(() => {
    if (status !== "unavailable") onRead?.(id);
    // Once per opening of the card.
  }, []);
  const n = `#${String(id)}`;
  return (
    <span className={s.grey} data-linked-status={status}>
      {status === "reading" ? (
        `Reading ${n}…`
      ) : status === "failed" ? (
        <>
          Couldn't read {n}
          <span className={cx(s.hint, s.hintBlock)}>Hover again to try once more</span>
        </>
      ) : (
        `${n} is not available`
      )}
    </span>
  );
}

export interface MissingLinkedProps {
  id: number;
  status: "reading" | "failed" | "unavailable";
  onRead?: (id: number) => void;
  /** The neutral ID badge. */
  children: ReactElement;
  open?: boolean;
}

/** The hover card of an item the page does not hold: grey lines while it is read once. */
export function MissingLinkedHover({ id, status, onRead, children, open }: MissingLinkedProps) {
  return (
    <HoverPopover
      label={`#${String(id)}`}
      content={<Missing id={id} status={status} {...(onRead ? { onRead } : {})} />}
      openOnFocus
      {...(open ? { open } : {})}
    >
      <span className={s.trigger} data-hover-trigger={id}>
        {children}
      </span>
    </HoverPopover>
  );
}
