import type { Filter, PropertyKind } from "../../../core/find/filters.ts";
import { chipText } from "../../../core/find/filterValues.ts";

/** The range of a filter as a chip writes it ("5–8", "from 5"); undefined without one that applies. */
export function rangeText(kind: PropertyKind, { property, from, to }: Filter): string | undefined {
  const range = {
    property,
    values: [],
    ...(from === undefined ? {} : { from }),
    ...(to === undefined ? {} : { to }),
  };
  return chipText("", kind, range, [])?.text.slice(": ".length);
}
