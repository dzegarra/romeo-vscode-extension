// The `menuFlags` message the three pages share (017 T006, plan "Messages"): what the host knows
// of each target the page draws, keyed `kind:id` (`workItem:24`, `pullRequest:<repoId>/57`,
// `branch:<repoId>/<name>`), for the `when` clauses of the right-click menu. Defined once; the
// three protocols use the type and `menuFlagsOf`.

import type { MenuFlagsMap } from "../core/menu/viewFlags";
import type { MenuFlags } from "../core/menu/target";

export type { MenuFlagsMap };

/** Host → page. A target with no entry has no flag: the menu hides what needs one. */
export interface MenuFlagsHostMessage {
  type: "menuFlags";
  flags: MenuFlagsMap;
}

/** The map of a `menuFlags` message, or `undefined` for any other message or a malformed one. */
export function menuFlagsOf(data: unknown): MenuFlagsMap | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const o = data as Record<string, unknown>;
  if (o["type"] !== "menuFlags") return undefined;
  const flags = o["flags"];
  if (typeof flags !== "object" || flags === null || Array.isArray(flags)) return undefined;
  const out: MenuFlagsMap = {};
  for (const [key, value] of Object.entries(flags)) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
    out[key] = value as MenuFlags;
  }
  return out;
}
