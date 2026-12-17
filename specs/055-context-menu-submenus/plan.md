# Implementation Plan: Context menu submenus

**Branch**: `055-context-menu-submenus` | **Date**: 2026-12-17 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/055-context-menu-submenus/spec.md`

## Summary

The action catalogue ([catalog.ts](../../src/core/menu/catalog.ts)) gives each entry an optional submenu place. The manifest generator writes VS Code `submenus` and one menu per submenu next to `webview/context`, and the Details All actions… picker lists the same sections with a titled separator each. No webview code changes: the targets and their `data-vscode-context` stay as they are (017/FR-001).

## Technical Context

<!-- The shared stack is in docs/architecture.md; only what this feature changes. -->

**Primary Dependencies**: VS Code `contributes.submenus` and submenu items in `menus` (available since 1.50; 1.95 is the floor)

**Performance Goals**: no request (FR-007)

**Constraints**: the catalogue stays pure (constitution VI); package.json stays generated from it (017/FR-002)

**Scale/Scope**: 46 catalogue entries, 5 submenus, 3 webviews

## Constitution Check

- I Any process: no type, state or field name is added; titles and conditions are unchanged (FR-001). ✅
- II Unknown means silent: a submenu is shown only when an entry applies (FR-005). ✅
- III, IV, V, VII: no read, no write, no API fact, no secret. ✅
- VI Pure logic: the sections and the manifest come from `src/core/menu`, tested there. ✅
- VIII, IX UI: no UI piece of ours: the menus are VS Code's own. ✅

## Project Structure

```text
src/core/menu/
├── catalog.ts          # submenu places, SUBMENUS, menuSectionsFor, packageMenus with submenus
└── catalog.test.ts     # manifest sync for submenus; FR-002/FR-003 layouts; flat branch menu
src/commands/menu.ts    # showActionsQuickPick: sections with titled separators (FR-006)
package.json            # regenerated: contributes.submenus, menus.<submenu id>
specs/017-context-menus-actions/spec.md   # FR-002, FR-013 rewritten in place
```

**Structure Decision**: everything stays in the catalogue module, which already owns the menu part of package.json.

**UI**: No UI.

## Decisions

- **One submenu id per name, shared by work items and pull requests** (`romeo-azdo.menu.sub.branch`, `.link`, `.teamRules`, `.copy`, `.workItem`): the entries' clauses already test `adoKind`, so the same Branch ▸ shows the work item's or the PR's entries. Rejected one submenu per target kind: twice the ids for the same result.
- **A branch target stays flat (FR-004)**: an entry with a submenu place puts only its `workItem` and `pullRequest` clauses in the submenu; its `branch` clause stays a top-level item at the entry's `group`/`order`, as today. The same command then appears in two menus, which VS Code allows.
- **The submenu item gets its own `when`** (FR-005): the webviews' test and the OR of the submenu clauses of its entries. This does not rely on VS Code hiding an empty submenu, a behaviour with no documentation, and the catalogue test can check it.
- **Top-level places**: work item edit group `5_edit`: Change state…@1, Assign to…@2, Fill field value…@3, Add task…@4 (Add task… leaves `6_create`). Submenus in group `9_more`: Work item@1, Branch@2, Link@3, Team rules@4, Copy@5. `1_pr`, `2_pr` and `3_open` stay as they are.
- **Inside a submenu**: groups `1_…` and `2_…` give the separators of FR-002 and FR-003 (Branch: actions | Remove worktree, Delete branch…; Link: links | dependencies). The order is the spec's.
- **Header row** (FR-008): `MENU_HEADERS`, five commands `romeo-azdo.menu.header.<id>` with `enablement: "false"` (greyed, never run, so no handler), hidden from the palette, in group `0_header` before every other group. Their `when` reads `adoKind` and `adoLevel`. Kept out of `ACTION_CATALOG`, so All actions… does not list them. A menu title is static: rejected a header per known type name (constitution I).
- **All actions…** (FR-006): `menuSectionsFor(target, flags)` returns the top-level entries, then one section per submenu that has an applicable entry, titled with the submenu's label. The QuickPick puts a separator with that label before each section and keeps the blank separators between groups.

## Data

```ts
type SubmenuId = "workItem" | "branch" | "link" | "teamRules" | "copy";
// id in package.json: `romeo-azdo.menu.sub.${SubmenuId}`; label: Work item, Branch, Link, Team rules, Copy
export const SUBMENUS: readonly { id: SubmenuId; label: string; order: number }[];

interface CatalogEntry {
  // …unchanged fields; group/order stay the top-level place (used by a branch target and by entries with no submenu)
  submenu?: { id: SubmenuId; group: string; order: number };
}

interface MenuSection { title?: string; entries: CatalogEntry[] } // title: the submenu label, none at the top level
export function menuSectionsFor(target: MenuTarget, flags: MenuFlags): MenuSection[];
```

`packageMenus()` adds `submenus: { id; label }[]` and `submenuMenus: Record<string, { command; when; group }[]>`, and its `context` gains the submenu items `{ submenu; when; group }`. `entriesFor` stays (its callers other than All actions… are unchanged).

## Messages

- package.json `contributes.submenus`: five entries, generated. No new command, setting or webview message.

## Checks

1. Sidebar: right-click a requirement of the open project with a branch, a broken rule and a fill entry: FR-002 layout; each submenu holds its entries.
2. Right-click an item with no rule alert: no Team rules ▸. An item of another project: Open entries and Copy ▸ only.
3. Prs tab: right-click my open PR with a work item: FR-003 layout; a PR with no work item has no Work item ▸.
4. Details panel and timeline: the same menus for the same targets.
5. Details panel: right-click a branch row: flat menu as before.
6. Details ⋯ > All actions…: top-level entries, then Branch, Link, Team rules, Copy separators with their entries.
