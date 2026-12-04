import type { BeforeCompletionItem } from "../../detailsProtocol.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { StateMarker } from "../StateMarker/StateMarker.tsx";
import s from "./BeforeCompletion.module.css";

export interface BeforeCompletionProps {
  items: BeforeCompletionItem[];
  /** A click on a predecessor opens that item. */
  onOpen?: (id: number) => void;
}

function Dashed() {
  return (
    <svg
      className={s.dashed}
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <rect x="2.5" y="2.5" width="11" height="11" rx="2" strokeDasharray="2 2" />
    </svg>
  );
}

function Item({ item, onOpen }: { item: BeforeCompletionItem; onOpen?: (id: number) => void }) {
  if (item.kind === "predecessor")
    return (
      <li className={s.item}>
        {item.state ? <StateMarker state={item.state} ringOnly size="sm" /> : null}
        <span className={s.text}>
          <button type="button" className={s.link} onClick={() => onOpen?.(item.id)}>
            #{item.id} {item.title}
          </button>
          <br />
          <span className={s.meta}>
            {item.assignee ? `open predecessor, ${item.assignee}` : "open predecessor"}
          </span>
        </span>
        {item.assignee ? <Avatar name={item.assignee} person={item.personKey} size="sm" /> : null}
      </li>
    );
  // A team rule the item breaks: the red ring with a "!" and the rule's message, as the old checklist.
  if (item.kind === "alert")
    return (
      <li className={s.item} data-alert="">
        <span className={s.broken} aria-hidden="true">
          !
        </span>
        <span className={s.text}>{item.message}</span>
      </li>
    );
  const required = item.kind === "requiredField";
  return (
    <li className={s.item}>
      <Dashed />
      <span className={s.text}>
        {item.kind === "listedTag" ? `Tag ${item.name} is missing` : `${item.name} is empty`}
        <br />
        <span className={s.meta}>{required ? "required to complete" : "on your list"}</span>
      </span>
    </li>
  );
}

/** What stands in the way of completing the item (012): open predecessors, empty required or listed fields, missing listed tags. */
export function BeforeCompletion({ items, onOpen }: BeforeCompletionProps) {
  return (
    <section className={s.box} aria-labelledby="details-before-heading">
      <h2 id="details-before-heading" className={s.heading}>
        Before completion
        {items.length > 0 ? <span className={s.count}>{items.length}</span> : null}
      </h2>
      {items.length === 0 ? (
        <span className={s.clear}>
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={s.ok}
            aria-hidden="true"
          >
            <circle cx="8" cy="8" r="6" />
            <path d="m5.5 8.25 1.75 1.75 3.25-3.75" />
          </svg>
          Nothing in the way
        </span>
      ) : (
        <ul className={s.list}>
          {items.map((it, i) => (
            <Item key={`${i}-${it.kind}`} item={it} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </section>
  );
}
