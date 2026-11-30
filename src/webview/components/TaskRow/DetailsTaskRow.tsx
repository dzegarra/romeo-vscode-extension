import type { PersonKey } from "../../../core/avatars/descriptor";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { StateOption } from "../../detailsProtocol.ts";
import type { MenuLevel } from "../../../core/menu/target.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { Hint } from "../Tooltip/Hint.tsx";
import { StateMarker } from "../StateMarker/StateMarker.tsx";
import { toInfo } from "../StateBar/StateBar.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import type { Assignee, TypeInfo } from "../types.ts";
import s from "./DetailsTaskRow.module.css";

/** The bordered list the details rows (and the Add task row) sit in. */
export function TaskList({ children }: { children: ReactNode }) {
  return <ul className={s.list}>{children}</ul>;
}

export function Spinner({ size }: { size: number }) {
  return (
    <svg
      className={s.spin}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path d="M8 2a6 6 0 1 1-6 6" />
    </svg>
  );
}

/** A 14 px icon that names what is linked; hover or focus opens the list. It opens nothing. */
function LinkIcon({
  kind,
  glyph,
  heading,
  lines,
  open,
}: {
  kind: "branches" | "pullRequests";
  glyph: "git-branch" | "git-pr";
  heading: string;
  lines: string[];
  open: boolean;
}) {
  return (
    <Hint
      open={open}
      text={
        <>
          <span className={s.tipLine}>{heading}</span>
          {lines.map((l, i) => (
            <span key={i} className={s.tipLine}>
              {l}
            </span>
          ))}
        </>
      }
    >
      <span
        className={cx(s.link, kind === "pullRequests" ? s.linkPr : s.linkBranch)}
        tabIndex={0}
        aria-label={`${heading}: ${lines.join(", ")}`}
      >
        <Glyph name={glyph} size={14} />
      </span>
    </Hint>
  );
}

export interface DetailsTaskRowProps {
  id: number;
  title: string;
  type: TypeInfo;
  /** The level the right-click menu keys on (017). */
  menuLevel?: MenuLevel;
  /** A name, "You", or nothing for unassigned. */
  assignee?: Assignee;
  /** The assignee's photo key (016). */
  personKey?: PersonKey;
  /** The type's states in process order; the current one is marked. */
  states: StateOption[];
  /** The state being written: the pill shows a spinner and its name. */
  writing?: string;
  /** Azure DevOps' message of the last refused move. */
  refused?: string;
  /** Branches linked to the task, already formatted ("repo: branch"); an icon names them. */
  branches?: string[];
  /** Pull requests linked to the task; an icon names them. */
  pullRequests?: { id: number; title?: string }[];
  /** Draws one of the icons' tooltips open (stories). */
  tipOpen?: "branches" | "pullRequests";
  /** Another write is in flight: the pill waits. */
  disabled?: boolean;
  /** Opens the task in its own panel. */
  onOpen?: () => void;
  /** A state other than the current one (after the confirmation, if it asks for one). */
  onMove?: (to: string) => void;
  /** The states menu starts open (stories). */
  menuOpen?: boolean;
  /** The confirmation of a move to this state starts open (stories). */
  confirming?: string;
}

/**
 * A task of the details panel (012 story 5): the TaskRow's pieces plus a state pill that
 * opens the type's states, with FR-019's inline confirmation and the write's progress and
 * refusal under the row. It is a plain list item, not a tree item.
 */
export function DetailsTaskRow({
  id,
  title,
  type,
  menuLevel,
  assignee,
  personKey,
  states,
  writing,
  refused,
  branches,
  pullRequests,
  tipOpen,
  disabled,
  onOpen,
  onMove,
  menuOpen,
  confirming,
}: DetailsTaskRowProps) {
  const [open, setOpen] = useState(menuOpen ?? false);
  const [pending, setPending] = useState<string | undefined>(confirming);
  const pill = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const current = states.find((o) => o.current);
  const busy = writing !== undefined;

  // The menu takes the focus on its first item that can be picked; a click outside closes it.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!(e.target instanceof Node) || !menu.current?.parentElement?.contains(e.target))
        setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  useEffect(() => {
    if (open && !menuOpen)
      menu.current?.querySelector<HTMLElement>("[role=menuitem]:not([aria-disabled])")?.focus();
  }, [open, menuOpen]);
  useEffect(() => {
    if (pending !== undefined && confirming === undefined)
      strip.current?.querySelector<HTMLElement>("button")?.focus();
  }, [pending, confirming]);
  // Nothing is asked while a write is in flight.
  useEffect(() => {
    if (busy) {
      setPending(undefined);
      setOpen(false);
    }
  }, [busy]);

  const closeMenu = () => {
    setOpen(false);
    pill.current?.focus();
  };
  const cancel = () => {
    setPending(undefined);
    pill.current?.focus();
  };
  const pick = (o: StateOption) => {
    if (o.current) return;
    setOpen(false);
    if (o.confirm) setPending(o.name);
    else {
      pill.current?.focus();
      onMove?.(o.name);
    }
  };
  const asking = busy ? undefined : pending;

  return (
    <li
      className={cx(s.row, (asking !== undefined || refused !== undefined) && s.tall)}
      data-id={id}
      data-level={menuLevel}
      data-type-name={type.name}
      aria-busy={busy || undefined}
      onKeyDown={(e) => {
        if (e.key === "Escape" && asking !== undefined) {
          e.stopPropagation();
          cancel();
        }
      }}
    >
      <RefBadge kind="item" id={id} type={type} size="sm" />
      <button type="button" className={s.title} onClick={onOpen}>
        {title}
      </button>
      {branches && branches.length > 0 ? (
        <LinkIcon
          kind="branches"
          glyph="git-branch"
          heading="Branches"
          lines={branches}
          open={tipOpen === "branches"}
        />
      ) : null}
      {pullRequests && pullRequests.length > 0 ? (
        <LinkIcon
          kind="pullRequests"
          glyph="git-pr"
          heading="Pull requests"
          lines={pullRequests.map((p) => (p.title ? `!${p.id} ${p.title}` : `!${p.id}`))}
          open={tipOpen === "pullRequests"}
        />
      ) : null}
      {assignee === undefined ? null : <Avatar name={assignee} person={personKey} size="sm" />}
      {busy ? (
        <span className={cx(s.pill, s.busy)} role="status">
          <Spinner size={12} />
          {writing}
        </span>
      ) : current ? (
        <span className={s.anchor}>
          <button
            type="button"
            ref={pill}
            className={cx(s.pill, (open || asking !== undefined) && s.open)}
            title={`Move #${id}: choose a state`}
            aria-label={`${current.name}. Move #${id}: choose a state`}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-controls={open ? menuId : undefined}
            disabled={disabled}
            onClick={() => setOpen(!open)}
          >
            <StateMarker state={toInfo(current)} ringOnly size="sm" />
            {current.name}
            <span className={s.chev}>
              <Glyph name="chevron-down" size={10} />
            </span>
          </button>
          {open ? (
            <div className={s.pop}>
              <div
                id={menuId}
                ref={menu}
                className={s.menu}
                role="menu"
                aria-label={`States of #${id}`}
                onKeyDown={(e) => {
                  const nodes = [
                    ...e.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]"),
                  ];
                  const at = nodes.indexOf(document.activeElement as HTMLElement);
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    closeMenu();
                  } else if (e.key === "ArrowDown") nodes[(at + 1) % nodes.length]?.focus();
                  else if (e.key === "ArrowUp")
                    nodes[(at - 1 + nodes.length) % nodes.length]?.focus();
                  else if (e.key === "Tab") setOpen(false);
                  else return;
                  if (e.key !== "Tab") e.preventDefault();
                }}
              >
                {states.map((o) => (
                  <button
                    key={o.name}
                    type="button"
                    role="menuitem"
                    className={s.item}
                    title={o.tooltip}
                    aria-disabled={o.current || undefined}
                    onClick={() => pick(o)}
                  >
                    <StateMarker state={toInfo(o)} ringOnly size="sm" />
                    {o.current ? `${o.name} (current)` : o.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </span>
      ) : null}
      {asking !== undefined ? (
        <div className={s.strip} role="alertdialog" aria-label="Confirm the move" ref={strip}>
          <span className={s.msg}>
            Move #{id} to <b>{asking}</b>?
          </span>
          <Button
            variant="primary"
            onClick={() => {
              setPending(undefined);
              onMove?.(asking);
            }}
          >
            Move
          </Button>
          <Button variant="secondary" onClick={cancel}>
            Cancel
          </Button>
        </div>
      ) : null}
      {refused !== undefined && !busy ? (
        <span className={s.err} role="alert">
          Azure DevOps refused: “{refused}”
        </span>
      ) : null}
    </li>
  );
}
