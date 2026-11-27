import { Fragment } from "react";
import { cx } from "../cx.ts";
import { Hint } from "../Tooltip/Hint.tsx";
import { TypeMarker } from "../TypeMarker/TypeMarker.tsx";
import type { CrumbItem } from "../types.ts";
import s from "./Breadcrumb.module.css";

export interface BreadcrumbProps {
  /** Parents, top first. Stops silently at a parent the user cannot read. */
  items: CrumbItem[];
  /** A click on a crumb opens its item; without it the crumbs are plain text. */
  onOpen?: (id: number) => void;
  /**
   * `nearest` (default, the cards): only the nearest parent shows its title.
   * `all` (the details header): every parent shows its title; the nearest one shortens first.
   */
  titles?: "nearest" | "all";
}

/** A quiet line under a title: "in" + type tiles and ids, with the nearest (or every) parent's title. */
export function Breadcrumb({ items, onOpen, titles = "nearest" }: BreadcrumbProps) {
  const all = titles === "all";
  return (
    <nav className={s.root} aria-label="Parents">
      <span className={s.in}>in</span>
      {items.map((c, i) => {
        const last = i === items.length - 1;
        const label = `${c.type.name} ${c.id}: ${c.title ?? ""}`;
        const className = all ? (last ? s.near : s.ancestor) : last ? s.last : s.item;
        const content = (
          <>
            <TypeMarker type={c.type} size="sm" />
            <span className={s.id}>#{c.id}</span>
            {(last || all) && c.title ? <span className={s.title}>{c.title}</span> : null}
          </>
        );
        return (
          <Fragment key={c.id}>
            {i > 0 && (
              <span className={s.sep} aria-hidden="true">
                /
              </span>
            )}
            {onOpen ? (
              <Hint text={label}>
                <button
                  type="button"
                  className={cx(className, s.crumb)}
                  aria-label={label}
                  onClick={() => onOpen(c.id)}
                >
                  {content}
                </button>
              </Hint>
            ) : (
              <span className={className} title={label}>
                {content}
              </span>
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}
