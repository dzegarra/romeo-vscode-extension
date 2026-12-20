import { Fragment, type ReactNode } from "react";
import type { FieldRowModel, FieldsModel } from "../../detailsProtocol.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import { Hint } from "../Tooltip/Hint.tsx";
import s from "./FieldList.module.css";

export interface FieldListProps {
  fields: FieldsModel;
  /** "Show N more fields" is unfolded. Controlled: the page keeps it in its webview state. */
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}

/** A date with its full moment in a tooltip (the dotted underline says it is there). */
function When({ text, full, plain }: { text: string; full: string; plain?: boolean }) {
  return (
    <Hint text={full}>
      <span className={plain ? s.whenPlain : s.when} tabIndex={0}>
        {text}
      </span>
    </Hint>
  );
}

function Value({ row }: { row: FieldRowModel }): ReactNode {
  const v = row.value;
  switch (v.kind) {
    case "text":
      return v.text;
    case "date":
      return <When text={v.text} full={v.full} plain />;
    case "person":
      return (
        <>
          <Avatar name={v.name} person={v.personKey} size="sm" />
          {v.name}
          {v.dateText ? <When text={v.dateText} full={v.dateFull ?? v.dateText} /> : null}
        </>
      );
  }
}

function Rows({ rows }: { rows: FieldRowModel[] }) {
  return rows.map((r) => (
    <Fragment key={r.label}>
      <dt className={s.label}>{r.label}</dt>
      <dd className={s.value}>
        <Value row={r} />
      </dd>
    </Fragment>
  ));
}

/** The "Details" box: the type's form groups, people as avatars, dates with their full moment. */
export function FieldList({ fields, expanded = false, onExpandedChange }: FieldListProps) {
  const { groups, more } = fields;
  if (groups.length === 0 && more.length === 0) return null;
  return (
    <section className={s.box} aria-labelledby="details-fields-heading">
      <h2 id="details-fields-heading" className={s.heading}>
        Details
      </h2>
      <dl className={s.list}>
        {groups.map((g, i) => (
          <Fragment key={`${i}-${g.label}`}>
            {g.label ? <dt className={s.sub}>{g.label}</dt> : null}
            <Rows rows={g.rows} />
          </Fragment>
        ))}
        {expanded && more.length > 0 ? (
          <>
            <dt className={s.sub}>Not on the form</dt>
            <Rows rows={more} />
          </>
        ) : null}
      </dl>
      {more.length > 0 ? (
        <span className={s.more}>
          <Button
            variant="link"
            compact
            folds={expanded ? "open" : "closed"}
            onClick={() => onExpandedChange?.(!expanded)}
          >
            {expanded ? "Show fewer fields" : `Show ${more.length} more fields`}
            <Glyph name={expanded ? "chevron-up" : "chevron-down"} size={12} />
          </Button>
        </span>
      ) : null}
    </section>
  );
}
