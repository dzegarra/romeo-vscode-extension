# Tasks: Context menu submenus

**Input**: `specs/055-context-menu-submenus/` (spec.md, plan.md). Tests sit next to the catalogue (SC-002, SC-003). No UI task: the menus are VS Code's own.

## Format

`- [ ] Tnnn [P?] [US?] Description with path`. [P]: parallel, different files.

## Phase 1: Foundational (blocks every story)

- [x] T001 In `src/core/menu/catalog.ts` add `SubmenuId`, `SUBMENUS` and `submenu?` on `CatalogEntry`; `packageMenus()` also returns `submenus` and the submenu items with their own `when` (webview test and the OR of the clauses of their entries), and an entry with a submenu puts its `workItem` and `pullRequest` clauses in the submenu and keeps its `branch` clause at the top level (FR-001, FR-004, FR-005; plan Decisions, Data). Add `menuSectionsFor(target, flags)` (plan Data).
- [x] T002 Update `src/core/menu/catalog.test.ts`: the package.json sync also covers `contributes.submenus` and the submenu menus; a submenu's `when` holds only when one of its entries does (FR-005); no entry loses its title, command or condition (SC-003).

**Checkpoint**: the generator handles submenus; no entry is placed yet.

## Phase 2: User Story 1 - A short work item menu (P1) 🎯 MVP

**Goal**: FR-002 layout on the sidebar, Details panel and timeline.
**Independent Test**: spec US1; plan Checks 1, 2, 4 and 5.

- [x] T003 [US1] In `src/core/menu/catalog.ts` give the work item entries their places per FR-002 and plan Decisions: edit group `5_edit` (Change state…, Assign to…, Fill field value…, Add task…), submenus Branch, Link, Team rules, Copy in group `9_more`, separators inside by group; the branch target's entries stay flat.
- [x] T004 [US1] Add layout tests in `src/core/menu/catalog.test.ts`: a requirement of the open project with every flag on (FR-002 order, at most 11 top-level rows, SC-001); no Team rules ▸ without an alert; another project's item gets Open and Copy ▸ only; a branch target is unchanged; the sidebar, Details and timeline get the same menu (SC-002).
- [x] T005 [US1] Regenerate `package.json` with `UPDATE_MENUS=1 npx vitest run src/core/menu/catalog.test.ts`, then format it with oxfmt.

**Checkpoint**: US1 works; run plan Checks 1, 2, 4, 5.

## Phase 3: User Story 2 - A short pull request menu (P2)

**Goal**: FR-003 layout on PR cards and rows.
**Independent Test**: spec US2; plan Check 3.

- [x] T006 [US2] In `src/core/menu/catalog.ts` give the PR entries their places per FR-003: Work item ▸ (the three `openWorkItemIn…` entries), and the PR clauses of the shared Branch, Link, Team rules and Copy entries; the PR's own actions stay in `1_pr` and `2_pr`.
- [x] T007 [US2] Add the PR layout tests (a PR with and without a work item, mine and review) in `src/core/menu/catalog.test.ts`, regenerate `package.json` as in T005.

## Phase 4: User Story 3 - All actions… follows the menu (P3)

**Goal**: FR-006 sections in the Details picker.
**Independent Test**: spec US3; plan Check 6.

- [x] T008 [US3] In `src/commands/menu.ts` make `showActionsQuickPick` use `menuSectionsFor`: a separator titled with the submenu label before each section, blank separators between groups kept. Test `menuSectionsFor` order and titles in `src/core/menu/catalog.test.ts`.

## Phase 4b: Menu header (FR-008)

- [x] T010 In `src/core/menu/catalog.ts` add `MENU_HEADERS` and `headersFor(target)`; `packageMenus()` writes their commands (`enablement: "false"`), hidden palette entries and `0_header` items. Test in `src/core/menu/catalog.test.ts`; regenerate `package.json` as in T005.

## Phase 5: Polish

- [x] T009 Rewrite in place `specs/017-context-menus-actions/spec.md` FR-002 and FR-013 (menus have submenus; All actions… lists sections); no "replaced by" note. Run `npm run check`, then tick the tasks.

## Implement chats

One chat for T001–T009: every task touches `catalog.ts` or its test, and the stories depend on T001.
