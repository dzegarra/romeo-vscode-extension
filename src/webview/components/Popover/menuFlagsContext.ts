import { createContext } from "react";
import type { MenuFlagsMap } from "../../../core/menu/viewFlags.ts";

/**
 * What the host knows of each menu target (`menuFlags`, 017), for the hover card: it is portalled
 * out of the page's `markMenuTargets` root, so its chain lines write their own context from this.
 */
export const MenuFlagsContext = createContext<MenuFlagsMap>({});
