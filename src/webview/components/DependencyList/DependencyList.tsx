import type { DependencyRow } from "../../detailsProtocol.ts";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import { StateMarker } from "../StateMarker/StateMarker.tsx";
import s from "./DependencyList.module.css";

export interface DependencyListProps {
  predecessors: DependencyRow[];
  successors: DependencyRow[];
  /** A click on a row opens that item. */
  onOpen?: (id: number) => void;
}

/** The theme's colour and a filled circle stand in for a type the host did not send. */
const typeOf = (t: DependencyRow["type"]) => ({
  name: t?.name ?? "Work item",
  color: t?.color ?? "var(--fg-muted)",
  icon: t?.icon ?? "",
});

function Row({ row, onOpen }: { row: DependencyRow; onOpen?: (id: number) => void }) {
  return (
    <li
      className={s.row}
      data-id={row.id}
      data-level={row.menuLevel}
      data-type-name={row.typeName ?? row.type?.name}
    >
      {row.category ? (
        <StateMarker
          state={{
            name: row.state,
            category: row.category,
            ...(row.stateColor ? { color: row.stateColor } : {}),
          }}
          ringOnly
          size="sm"
        />
      ) : null}
      <span className={s.text}>
        <RefBadge
          kind="item"
          id={row.id}
          type={typeOf(row.type)}
          {...(row.category ? { category: row.category } : {})}
          stateName={row.state}
          size="sm"
        />{" "}
        <button type="button" className={s.link} onClick={() => onOpen?.(row.id)}>
          {row.title}
        </button>
        <br />
        <span className={s.meta}>
          {row.state}, {row.sprint ?? "no sprint"}
        </span>
      </span>
      {row.risk ? (
        <span className={s.risk} title="Its sprint ends after this item’s sprint starts">
          <svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M8 1.5 15 14H1Z" />
          </svg>
          risk
        </span>
      ) : null}
    </li>
  );
}

function Group({
  label,
  rows,
  onOpen,
}: {
  label: string;
  rows: DependencyRow[];
  onOpen?: (id: number) => void;
}) {
  if (rows.length === 0) return null;
  return (
    <div className={s.group}>
      <h3 className={s.sub}>{label}</h3>
      <ul className={s.list} aria-label={label}>
        {rows.map((r) => (
          <Row key={r.id} row={r} onOpen={onOpen} />
        ))}
      </ul>
    </div>
  );
}

/** The item's predecessors and successors, with a risk mark when a predecessor ends after this item starts (012, FR-013). */
export function DependencyList({ predecessors, successors, onOpen }: DependencyListProps) {
  const empty = predecessors.length === 0 && successors.length === 0;
  return (
    <section className={s.box} aria-labelledby="details-deps-heading">
      <h2 id="details-deps-heading" className={s.heading}>
        Dependencies
      </h2>
      {empty ? (
        <span className={s.meta}>No predecessors or successors.</span>
      ) : (
        <>
          <Group label="Predecessors" rows={predecessors} onOpen={onOpen} />
          <Group label="Successors" rows={successors} onOpen={onOpen} />
        </>
      )}
    </section>
  );
}
