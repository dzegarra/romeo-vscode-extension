import type { SyncRow } from "../../plannerProtocol.ts";
import s from "./SyncList.module.css";

/** The items of a sync: id, type, title and what changes. Shared with SyncDialog. */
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
