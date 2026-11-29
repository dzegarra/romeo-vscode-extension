/** `romeo-azdo.avatars.showPhotos` (016 US2): only an explicit `false` turns the photos off. */
export function photosEnabled(raw: unknown): boolean {
  return raw !== false;
}
