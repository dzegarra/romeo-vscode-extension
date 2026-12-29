import { usePhotoKey } from "../../avatars.tsx";
import { Avatar } from "./Avatar.tsx";

export interface PersonAvatarProps {
  /**
   * The person's key on the page: the photo is read by it (016's per-key store, through the page's `PhotoKeysProvider`
   * when it names people by another key), so a photo that arrives draws this avatar only.
   */
  person: string;
  /** The name the person goes by in the row this avatar sits in (the model's, by key). */
  name: string;
  size?: "xs" | "sm" | "md";
  /** The person card on hover; off by default, as the avatars of a person's own row (056/D4). */
  card?: false | undefined;
}

/**
 * A person's avatar by key (056/D4): the one piece the boards use to draw a person, so none of them forgets the key and
 * the photo is always read. `Avatar` stays presentational; the card on hover is `PersonHover`'s, by the same key.
 */
export function PersonAvatar({ person, name, size = "sm", card = false }: PersonAvatarProps) {
  const photoKey = usePhotoKey(person);
  return <Avatar name={name} size={size} card={card} {...(photoKey ? { person: photoKey } : {})} />;
}
