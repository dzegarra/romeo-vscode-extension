/** Model colors arrive without `#` (API-PROC); the page and the setting use `#rrggbb`. */
export const hex = (c: string | undefined): string | undefined =>
  c ? (c.startsWith("#") ? c : `#${c}`) : undefined;
