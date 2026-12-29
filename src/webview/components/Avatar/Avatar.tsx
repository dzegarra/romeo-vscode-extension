import type { PersonKey } from "../../../core/avatars/descriptor";
import { RenderCount } from "../../pageStore.ts";
import { useMyKey } from "../../avatars.tsx";
import { PersonHover, type PersonHoverReviewer } from "../PersonCard/PersonHover.tsx";
import type { Assignee } from "../types.ts";
import { AvatarFace } from "./AvatarFace.tsx";

export { avatarColour, initials } from "./AvatarFace.tsx";

export interface AvatarProps {
  /** "You", a display name, or undefined for unassigned. */
  name?: Assignee;
  size?: "xs" | "sm" | "md";
  /** The person's key (016): with a photo, it is drawn over the initials; "You" takes the user's own key. */
  person?: PersonKey;
  /**
   * The person card that opens on hover (018 FR-011). On by default for a named person; `false` for
   * an avatar that is already inside a card; `{ reviewer, pr }` adds the vote and role of a reviewer.
   */
  card?: false | PersonHoverReviewer;
}

/** An avatar that opens the person's card on hover; unassigned or `card={false}` is the plain face. */
export function Avatar({ card, ...face }: AvatarProps) {
  const myKey = useMyKey();
  const { name, person } = face;
  if (card === false || !name || name === "Unassigned")
    return (
      <RenderCount id="Cap.Avatar">
        <AvatarFace {...face} />
      </RenderCount>
    );
  const key = (name === "You" ? myKey : person) ?? name;
  return (
    <RenderCount id="Cap.Avatar">
      <PersonHover name={name} personKey={key} {...(person ? { person } : {})} {...card}>
        <AvatarFace {...face} untitled />
      </PersonHover>
    </RenderCount>
  );
}
