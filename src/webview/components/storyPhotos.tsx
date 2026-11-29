// Photos for stories (stories only: not exported from index.ts). They are drawn inline (SVG data
// URIs): no real photo and no network (016 FR-013). The store is a stand-in that answers a fixed map,
// so a story needs no host. Keys: `key-2`, `key-3`... people with a photo; `key-none`: none yet;
// `key-broken`: an image that cannot be drawn; `key-me`: the user's own photo.

import type { ReactNode } from "react";
import { AvatarProvider, type AvatarStore } from "../avatars.tsx";

const draw = (body: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${body}</svg>`)}`;
const bust = (ground: string, figure: string) =>
  draw(
    `<rect width="32" height="32" fill="${ground}"/><circle cx="16" cy="12" r="6" fill="${figure}"/><path d="M4 32c2-9 8-11 12-11s10 2 12 11z" fill="${figure}"/>`,
  );
export const PHOTOS: Record<string, string> = {
  "key-2": bust("#8a5fb0", "#e8d2f2"),
  "key-4": bust("#2f7d6d", "#d3efe8"),
  "key-me": bust("#d9a441", "#4a3210"),
  "key-light": draw(
    '<rect width="32" height="32" fill="#f4f4f4"/><circle cx="16" cy="14" r="7" fill="#fff"/>',
  ),
  "key-dark": draw(
    '<rect width="32" height="32" fill="#0c0c0c"/><circle cx="16" cy="14" r="7" fill="#1c1c1c"/>',
  ),
  "key-broken": "data:image/png;base64,AAAA",
};

/** A story decorator: the page's avatar store with these photos; `me` is the user's own key. */
export const withPhotos =
  (me = "key-me") =>
  (Story: () => ReactNode) => {
    const store: AvatarStore = {
      register: () => () => undefined,
      receive: () => false,
      subscribe: () => () => undefined,
      photo: (key) => (key ? PHOTOS[key] : undefined),
      me: () => me,
    };
    return (
      <AvatarProvider store={store}>
        <Story />
      </AvatarProvider>
    );
  };
