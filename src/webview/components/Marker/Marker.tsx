import { Fragment, type ReactNode } from "react";
import type { PersonKey } from "../../../core/avatars/descriptor";
import { Avatar } from "../Avatar/Avatar.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import s from "./Marker.module.css";

export type MarkerProps =
  | { kind: "notAssigned"; assignee: string; personKey?: PersonKey }
  | { kind: "waiting"; ids: number[]; unreadable?: number }
  | { kind: "duplicateOf"; ids: number[] }
  | { kind: "hasDuplicates"; ids: number[] }
  | { kind: "notOnBoard"; text: string };

function Ids({ ids, onSelectId }: { ids: number[]; onSelectId?: (id: number) => void }) {
  return (
    <>
      {ids.map((id, i) => (
        <Fragment key={id}>
          {i > 0 && ", "}
          <button type="button" className={s.id} tabIndex={-1} onClick={() => onSelectId?.(id)}>
            #{id}
          </button>
        </Fragment>
      ))}
    </>
  );
}

/** A chip on a card for something the user must know. Ids select the item when listed, else open it. */
export function Marker(props: MarkerProps & { onSelectId?: (id: number) => void }) {
  const { onSelectId } = props;
  let lead = <Glyph name="copy" size={12} />;
  let text: ReactNode;
  switch (props.kind) {
    case "notAssigned":
      lead = <Avatar name={props.assignee} person={props.personKey} size="sm" />;
      text = `Assigned to ${props.assignee}`;
      break;
    case "waiting":
      lead = <Glyph name="clock" size={12} />;
      text = (
        <>
          Waiting for <Ids ids={props.ids} onSelectId={onSelectId} />
          {props.unreadable ? ` and ${props.unreadable} you cannot read` : ""}
        </>
      );
      break;
    case "duplicateOf":
      text = (
        <>
          Duplicate of <Ids ids={props.ids} onSelectId={onSelectId} />
        </>
      );
      break;
    case "hasDuplicates":
      text = (
        <>
          Has duplicate <Ids ids={props.ids} onSelectId={onSelectId} />
        </>
      );
      break;
    case "notOnBoard":
      lead = <Glyph name="eye-off" size={12} />;
      text = props.text;
      break;
  }
  return (
    <span className={cx(s.root, s[props.kind])}>
      <span className={s.lead}>{lead}</span>
      <span className={s.text}>{text}</span>
    </span>
  );
}
