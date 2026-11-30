// A person's photo as a round icon for a QuickPick `iconPath` (spec 017, Assign to…): an SVG with a circle clip
// around the photo, since a QuickPick draws its icons square. Pure.

const IMAGE_URI = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

/** Whether `value` is a photo data URI as the avatar store keeps them (a safe thing to put in an attribute). */
export const isPhotoDataUri = (value: string): boolean => IMAGE_URI.test(value);

/** The round SVG of a photo; `undefined` when it is not a photo data URI. */
export function roundAvatarSvg(dataUri: string, size = 32): string | undefined {
  if (!isPhotoDataUri(dataUri)) return undefined;
  const r = size / 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    `<defs><clipPath id="c"><circle cx="${r}" cy="${r}" r="${r}"/></clipPath></defs>` +
    `<image width="${size}" height="${size}" preserveAspectRatio="xMidYMid slice" clip-path="url(#c)" href="${dataUri}" xlink:href="${dataUri}"/>` +
    `</svg>`
  );
}

/** A file name for a person's key: letters, digits, `-` and `_` kept, the rest `_`, plus a short hash so two keys never meet. */
export function avatarFileName(key: string): string {
  let hash = 5381;
  for (const ch of key) hash = ((hash * 33) ^ ch.codePointAt(0)!) >>> 0;
  return `${key.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80)}-${hash.toString(16)}.svg`;
}
