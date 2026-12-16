// The process line of the Glossary header (053/FR-002).

/** One entry of the organization's process list (API-PROCX-1). */
export interface ProcessEntry {
  typeId: string;
  name: string;
  parentProcessTypeId?: string;
}

/** A system process answers the all-zero GUID as its parent: it inherits from nothing. */
const NO_PARENT = /^[0-]*$/;

/**
 * The project's process name and, for an inherited process, its parent's name.
 * `name` is the project's `templateName` (API-ORG-2); undefined when it is missing.
 * Without the list (not read, or failed) the name stands alone (053/FR-010).
 */
export function processLabel(
  name: string | undefined,
  typeId: string,
  list: readonly ProcessEntry[] | undefined,
): { name: string; parent?: string } | undefined {
  if (!name) return undefined;
  const parentId = list?.find((p) => p.typeId === typeId)?.parentProcessTypeId;
  if (!parentId || NO_PARENT.test(parentId)) return { name };
  const parent = list?.find((p) => p.typeId === parentId)?.name;
  return parent ? { name, parent } : { name };
}
