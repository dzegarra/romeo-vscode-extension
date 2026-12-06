// The right-click entries of a link of the release planner (034): one command each, shown by `plannerLink` of the
// element under the pointer and only while the plan is unlocked (`planEditing`). Pure data: package.json is written
// from here (`UPDATE_MENUS=1 npx vitest run src/core/menu/catalog.test.ts`).
import type { LinkMenuTarget, MenuTargetKind } from "./linkEdits";

export type LinkMenuAction = MenuTargetKind | "delete";

export interface LinkMenuEntry {
  action: LinkMenuAction;
  command: string;
  title: string;
  /** The `plannerLink` values that show it. */
  lines: readonly LinkMenuTarget["line"][];
  order: number;
}

export const LINK_MENU: readonly LinkMenuEntry[] = [
  {
    action: "dependency",
    command: "romeo-azdo.planner.linkToDependency",
    title: "Make it a dependency…",
    lines: ["related"],
    order: 1,
  },
  {
    action: "related",
    command: "romeo-azdo.planner.linkToRelated",
    title: "Make it a related link",
    lines: ["dependency"],
    order: 1,
  },
  {
    action: "duplicate",
    command: "romeo-azdo.planner.linkToDuplicate",
    title: "Make it a duplicate link…",
    lines: ["dependency", "related"],
    order: 2,
  },
  {
    action: "delete",
    command: "romeo-azdo.planner.linkDelete",
    title: "Delete link",
    lines: ["dependency", "related"],
    order: 3,
  },
];

export const linkMenuWhen = (e: LinkMenuEntry): string =>
  `webviewId == 'romeo-azdo.planner' && planEditing && ${
    e.lines.length === 1
      ? `plannerLink == '${e.lines[0] as string}'`
      : `plannerLink =~ /^(${e.lines.join("|")})$/`
  }`;

/** The parts of package.json this menu owns, in the shape of `packageMenus` of the catalogue. */
export function linkPackageMenus(): {
  commands: { command: string; title: string; category: string }[];
  palette: { command: string; when: string }[];
  context: { command: string; when: string; group: string }[];
} {
  return {
    commands: LINK_MENU.map(({ command, title }) => ({ command, title, category: "Romeo" })),
    palette: LINK_MENU.map(({ command }) => ({ command, when: "false" })),
    context: LINK_MENU.map((e) => ({
      command: e.command,
      when: linkMenuWhen(e),
      group: `planner_link@${String(e.order)}`,
    })),
  };
}
