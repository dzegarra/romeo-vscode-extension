import { Fragment } from "react";
import { TypeMarker } from "../TypeMarker/TypeMarker.tsx";
import type { CrumbItem } from "../types.ts";
import s from "./Breadcrumb.module.css";

export interface BreadcrumbProps {
  /** Parents, top first. Stops silently at a parent the user cannot read. */
  items: CrumbItem[];
}

/** A quiet line under a card's title: "in" + type tiles and ids; the nearest parent adds its title. */
export function Breadcrumb({ items }: BreadcrumbProps) {
  return (
    <nav className={s.root} aria-label="Parents">
      <span className={s.in}>in</span>
      {items.map((c, i) => {
        const last = i === items.length - 1;
        return (
          <Fragment key={c.id}>
            {i > 0 && (
              <span className={s.sep} aria-hidden="true">
                /
              </span>
            )}
            <span
              className={last ? s.last : s.item}
              title={`${c.type.name} ${c.id}: ${c.title ?? ""}`}
            >
              <TypeMarker type={c.type} size="sm" />
              <span className={s.id}>#{c.id}</span>
              {last && c.title ? <span className={s.title}>{c.title}</span> : null}
            </span>
          </Fragment>
        );
      })}
    </nav>
  );
}
