// Type and state names are compared without case: Azure DevOps treats them so.

export const sameName = (a: string, b: string): boolean =>
  a.localeCompare(b, undefined, { sensitivity: "accent" }) === 0;

export const includesName = (list: readonly string[], name: string): boolean =>
  list.some((x) => sameName(x, name));
