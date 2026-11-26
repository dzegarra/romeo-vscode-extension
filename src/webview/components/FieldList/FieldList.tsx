import type { DetailsViewModel } from "../../detailsProtocol.ts";
import s from "./FieldList.module.css";

export interface FieldListProps {
  fields: DetailsViewModel["fields"];
}

export function FieldList({ fields }: FieldListProps) {
  if (fields.length === 0) return null;
  return (
    <section className={s.box} aria-labelledby="details-fields-heading">
      <h2 id="details-fields-heading" className={s.heading}>
        Details
      </h2>
      <dl className={s.list}>
        {fields.map((f) => (
          <div key={f.label} className={s.row}>
            <dt className={s.label}>{f.label}</dt>
            <dd className={s.value}>{f.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
