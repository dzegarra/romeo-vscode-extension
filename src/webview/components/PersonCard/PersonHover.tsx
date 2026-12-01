import type { ReactElement } from "react";
import type { PersonCardReviewer } from "../../../core/cards/person";
import { usePerson } from "../../persons.tsx";
import { HoverPopover } from "../Popover/Popover.tsx";
import { PersonCard } from "./PersonCard.tsx";

/** What the caller holds that the host does not: the reviewer's vote and role on a pull request. */
export interface PersonHoverReviewer {
  reviewer?: PersonCardReviewer;
  /** The pull request number, for "On PR 61". */
  pr?: number;
}

export interface PersonHoverProps extends PersonHoverReviewer {
  name: string;
  /** What the host is asked with: the photo key, else any text that finds the person again. */
  personKey: string;
  /** The photo key, when the person has one. */
  person?: string;
  /** The avatar: the one element the pointer rests on. */
  children: ReactElement;
}

/** The card the host answers, drawn at once with the name the caller has; asked only once it opens. */
function Live({ name, personKey, person, reviewer, pr }: Omit<PersonHoverProps, "children">) {
  const model = usePerson(personKey, name);
  return (
    <PersonCard
      card={{ ...model, name: model?.name ?? name, ...(reviewer ? { reviewer } : {}) }}
      {...(person ? { person } : {})}
      {...(pr !== undefined ? { pr } : {})}
    />
  );
}

/** Wraps an avatar: after the hover delay (not in a 260 px panel) its person's card opens. */
export function PersonHover({ children, ...card }: PersonHoverProps) {
  return (
    <HoverPopover label={`${card.name}, person card`} content={<Live {...card} />}>
      {children}
    </HoverPopover>
  );
}
