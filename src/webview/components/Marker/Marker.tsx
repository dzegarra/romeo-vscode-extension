import { Fragment, type ReactNode } from "react";
import type { PersonKey } from "../../../core/avatars/descriptor";
import { Avatar } from "../Avatar/Avatar.tsx";
import { Badge } from "../Badge/Badge.tsx";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";

export type MarkerProps =
  | { kind: "notAssigned"; assignee: string; personKey?: PersonKey }
  | { kind: "waiting"; ids: number[]; unreadable?: number }
  | { kind: "duplicateOf"; ids: number[] }
  | { kind: "hasDuplicates"; ids: number[] };

function Ids({ ids, onSelectId }: { ids: number[]; onSelectId?: (id: number) => void }) {
  return (
    <>
      {ids.map((id, i) => (
        <Fragment key={id}>
          {i > 0 && ", "}
          <Button variant="link" inline tabIndex={-1} onClick={() => onSelectId?.(id)}>
            <span className="font-mono">#{id}</span>
          </Button>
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
      lead = <Avatar name={props.assignee} person={props.personKey} size="xs" />;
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
  }
  return (
    <Badge tone={props.kind === "waiting" ? "warning" : "outline"} className="max-w-full">
      <span className="inline-flex shrink-0">{lead}</span>
      <span className="truncate">{text}</span>
    </Badge>
  );
}
