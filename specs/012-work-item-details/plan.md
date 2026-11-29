# Implementation Plan: Work item details panel

**Branch**: `main` (solo project; feature dir `012-work-item-details`) | **Date**: 2026-11-16 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/012-work-item-details/spec.md`

## Summary

A webview panel in the editor area shows one work item: header, state bar, rich-text fields, track and next-step actions, branches, tasks or children, activity, and a side column with Before completion, Dependencies and Details. One panel is reused (with Back); Pin keeps an item in a tab of its own. The only writes are state moves (with a revision test and the confirmation setting), Add task, and the existing flows of 007 and 008.

Approach: a pure area `core/details/` turns plain inputs (the item and its linked items, the process model of its project, 004's card when listed, 007/008/009 facts, the team's card settings, field metadata, the activity answers) into a serialisable **DetailsViewModel**. A `DetailsStore` reads with batches and caches, owns the writes (optimistic, rolled back on refusal), and refreshes the items of every visible panel at the sidebar's cycle. `views/detailsPanels.ts` hosts the reused panel and the pinned ones; the page `webview/details/` draws the view model with new and existing components. Details in [research.md](research.md).

## Technical Context

**Language/Version**: TypeScript 7 (strict); extension host on the Node of VS Code 1.95 (Node 20)

**Primary Dependencies**: VS Code API 1.95 (`window.createWebviewPanel`, `WebviewPanel.onDidChangeViewState`, QuickPick, input box); webview in React 18, CSS Modules, Motion, lucide-react. No new runtime dependency: the rich-text sanitizer is a small allow-list module of our own (research R6).

**Storage**: memory: items by id with their revision (refreshed at the cycle), the process model of other projects (002's cache), card settings and field metadata per project and team (one hour), the activity of an item (past updates, completed PRs and finished builds never change: disk cache of 006/FR-005). Settings for FR-003, FR-012 (b) and FR-019. Pinned tabs are not restored at start-up.

**Testing**: Vitest 5: unit for `core/details/*` on recorded items of the four projects (`test/fixtures/<project>/`), plus new recordings: an item's updates, a refused state write, card settings, type fields (research R1–R4); the store with a fake gateway (requests counted against the spec's cost); the panel host's reuse and pin rules; components rendered to markup; stories for every new component state; a browser test of the page (`App.browser.test.tsx`) and `Screens.stories.tsx` at 640 and 1100 px.

**Target Platform**: VS Code 1.95+ desktop, Azure DevOps Services

**Project Type**: VS Code extension (extension host + webviews)

**Performance Goals**: opening a listed item: 1 request (0 when the item and every linked item are already in the store); another item: at most 2, plus its project's process model once; a write: 1 (its answer is the item, research R1); activity: 1 + 4 per PR, cached; a cycle: 1 batch for every visible panel together, skipped when the sidebar's cycle brought the items. Panel drawn within 1 s of the click (SC-001).

**Constraints**: strict webview CSP (rich text without inline styles or scripts, organization images embedded as `data:` URIs by the host, no remote image loaded: research R6); every request through `src/azdo/gateway.ts`, feature `details`; `src/core` imports neither `vscode` nor `src/azdo`; levels by category id, states by category, fields by role or metadata (constitution I).

**Scale/Scope**: one item with up to a few hundred linked items (batches of 200); up to ~10 pinned tabs; an activity of a few hundred events (a year-long item).

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design: still passes._

| Principle                                    | How the plan meets it                                                                                                                                                                                                                                           | Status |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| I. Any process, no configuration             | States from the type's metadata in process order (API-PROC-9), task level and bug category by category id, badges from the team's card settings, required fields from metadata, design hosts and the "in the way" list from settings (empty by default).        | Pass   |
| II. Unknown means silent                     | Unreadable linked items, PRs or builds are omitted; a predecessor or this item with no sprint has no risk mark; no card settings → only tags; unknown required fields → none listed; not-listed items have no track.                                            | Pass   |
| III. Read first, write on purpose            | Writes only on a click: state moves with `test /rev` (research R1) and the FR-019 confirmation, Add task, and 007/008's existing flows. Refusals change nothing and show Azure DevOps' message.                                                                 | Pass   |
| IV. A small request budget                   | Batches of 200, cache of the store shared with the sidebar, activity read only when scrolled into view and cached on disk once past, hidden panels read nothing, one batch per cycle for every visible panel.                                                   | Pass   |
| V. Verified facts only                       | Facts checked on the test organization on 2026-11-16 and added to docs/azure-devops-api.md (research R1–R4); card settings (API-BOARD-9, verified on Agile only) are checked on the four projects when their fixtures are recorded; nothing unverified is used. | Pass   |
| VI. Pure logic, tested on the four processes | `core/details/` is pure, tested with recorded data of the four projects; the host and the store are thin.                                                                                                                                                       | Pass   |
| VII. Secrets stay secret                     | Nothing beyond the gateway; the host downloads organization images with the token, the page never sees it; no token to another host.                                                                                                                            | Pass   |
| VIII. Specs first, design first              | Every UI row below has a path and a reference; the new designs are drafted on the canvas and approved before their code (Steps 3).                                                                                                                              | Pass   |
| IX. UI                                       | Tokens only; existing components reused (Breadcrumb, Badge, TypeMarker, StateMarker, Avatar, Track, TaskRow, FilterChip, Button, ViewState, Banner, Tooltip); every new component has loading, empty, error and disabled states as stories.                     | Pass   |

## Project Structure

### Documentation (this feature)

```text
specs/012-work-item-details/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R10
├── data-model.md        # DetailsInputs, DetailsViewModel and its parts, PanelSet
├── quickstart.md        # checks on the test projects
└── contracts/
    ├── messages.md      # host ↔ page messages of the panel; the sidebar's new openDetails
    └── settings.md      # commands, settings, what the panel takes from 002–011
```

### Source Code (repository root)

```text
src/
├── core/details/                        # NEW, pure, each with *.test.ts
│   ├── inputs.ts                        # DetailsInputs, DetailsSettings (data-model)
│   ├── stateBar.ts                      # states in order, Removed rule, confirmation rule (FR-004, FR-019)
│   ├── header.ts                        # breadcrumb, badges from card settings, sprint, design links (FR-002, FR-003)
│   ├── richText.ts                      # allow-list sanitizer, image sources (FR-005, R6)
│   ├── images.ts                        # organization image sources, replace by data URIs (R6)
│   ├── fields.ts                        # Details box: area, iteration, roles, created/changed, the rest (FR-006)
│   ├── beforeCompletion.ts              # open predecessors, required empty fields, opt-in list (FR-011, FR-012)
│   ├── dependencies.ts                  # predecessors, successors, risk rule (FR-013)
│   ├── children.ts                      # tasks (task level) or children; Add task type choice (FR-014)
│   ├── actions.ts                       # next step and menus from the track (story 3, FR-009)
│   ├── branches.ts                      # branches from 007's facts, or names from relations (FR-010)
│   ├── activity.ts                      # events from updates, PR iterations/threads, builds; kinds, top 5 (FR-015)
│   └── viewModel.ts                     # DetailsViewModel
├── core/links/openPredecessors.ts       # REUSED (005)
├── core/sidebar/track.ts                # REUSED (010): buildTrack for one item
├── azdo/endpoints/wit.ts                # CHANGED: updateState (test /rev), createChild, workItemUpdates, typeFields, imageAsDataUri (binary answer through the gateway, organization hosts only); writes tested in witWrites.test.ts
├── azdo/endpoints/process.ts            # CHANGED: typeRules (API-PROCX-20)
├── azdo/endpoints/work.ts               # CHANGED: cardSettings (API-BOARD-9), board named by the backlog level's id from the team's backlog configuration
├── azdo/endpoints/builds.ts             # CHANGED: prBuilds (API-BLD-2), if 008 does not already read them
├── store/detailsStore.ts                # NEW: reads, caches, writes (optimistic), visible-panel refresh, activity
├── views/detailsPanels.ts               # NEW: the reused panel and pinned tabs, history (Back), visibility
├── commands/details.ts                  # NEW: romeo-azdo.details.open (id or arg), openCard, pin (Back and Reload are page messages)
├── commands/sidebar.ts                  # CHANGED: the card's Open (id, hover icon, context menu) opens the panel
├── vscode/statusBarItem.ts              # CHANGED: a click opens the panel (011/FR-008)
├── vscode/settings.ts                   # CHANGED: detailsSettings()
├── webview/details/                     # NEW page: main.tsx, App.tsx, page.css, Screens.stories.tsx, App.browser.test.tsx
├── webview/detailsProtocol.ts           # NEW: the panel's view model and messages
├── webview/protocol.ts                  # CHANGED: openDetails message of the sidebar
├── webview/components/                  # NEW: StateBar, DetailsHeader, RichText, ActionBar, BranchList, ActivityList,
│                                        #      BeforeCompletion, DependencyList, FieldList, DetailsLayout
│                                        # CHANGED (variants): Track (wide), TaskRow (state badge button),
│                                        #      WorkItemCard (id link, hover Open icon, context menu Open)
├── extension.ts                         # CHANGED: wiring
├── vite.webview.mts                     # CHANGED: input `details`
└── package.json                         # CHANGED: commands, menus, romeo-azdo.details.* settings
design/previewMeta.ts, design/data.ts    # CHANGED: the new components and the panel's data
docs/azure-devops-api.md                 # CHANGED: the facts of research R1–R4
```

**Structure Decision**: the panel's rules are its own, so `core/details/`; it reuses 005's predecessor rule and 010's track builder instead of copying them. One store for the panel (not the sidebar's) because it reads items the sidebar does not list, but it looks up the sidebar's store first so a listed item costs nothing. One host module owns both the reused panel and the pinned ones so the reuse and pin rules are tested in one place.

**UI** (constitution VIII, IX; paths in docs/design-system.md):

| Component / screen                                  | Path                                          | Reference                                                       | States                                                                       |
| --------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Details page (`DetailsLayout`, two columns)         | new design                                    | old canvas, Details page; old `details Main` (port, generalize) | loading, item cannot be read, signed out, narrow (one column), pinned        |
| `DetailsHeader`                                     | redesign (old `WorkItemHeader`)               | old canvas; `Breadcrumb`, `TypeMarker`, `Badge`, `Avatar`       | no parent, no assignee, no badges, design links, long title                  |
| `StateBar`                                          | redesign (old `StateSelector`, `StateButton`) | old canvas; `StateMarker`                                       | current, hover tooltip, confirming, writing, refused, unknown state, Removed |
| `RichText`                                          | new design                                    | old canvas (description, acceptance criteria)                   | empty (hidden), long (folded), image as link                                 |
| `ActionBar` (next step, Checkout menu, ⋯)           | variant of `Button`                           | old canvas                                                      | each next step, PR published, running, disabled                              |
| `Track`, wide density                               | variant                                       | sidebar canvas, Track                                           | as 010                                                                       |
| `BranchList`                                        | port and generalize (old `BranchRows`)        | old canvas                                                      | none, checked out, ahead/behind, name only (not listed)                      |
| `TaskRow` with a state button, Add task row         | variant of `TaskRow`                          | sidebar canvas                                                  | writing, refused, adding, add refused                                        |
| `ActivityList` with kind chips                      | new design                                    | old canvas; `FilterChip`                                        | loading, empty, five then Show all, filtered, year marks                     |
| `BeforeCompletion`, `DependencyList`, `FieldList`   | redesign (old `Side`)                         | old canvas                                                      | nothing in the way, items, risk mark, empty                                  |
| `WorkItemCard`: id link, hover Open icon, menu Open | variant                                       | sidebar canvas                                                  | hover, focus                                                                 |

## Steps

1. **Facts and fixtures** (research R1–R4): add the verified facts to docs/azure-devops-api.md; record the new fixtures of the four projects.
2. **Pure** `core/details/*` with tests on the four processes; endpoints with request tests.
3. **Design** (blocking every UI task): draft the panel and its new components on the canvas's Explorations page with `/ui-design` (Opus), in two widths and the dark and light themes; the owner approves before any component code.
4. **Story 1**: store reads, panel host (reuse, Back, Pin), page, components, sidebar Open, status bar click, command by id.
5. **Story 2**: state write, confirmation setting, optimistic update and rollback, refusal messages.
6. **Story 3**: track, actions calling 007/008's flows, branches.
7. **Story 4**: Before completion, Dependencies, the FR-012 setting.
8. **Story 5**: tasks with state buttons, Add task, activity on scroll with its cache.
9. **Polish**: quickstart on the four projects, Storybook fidelity check (`ui-check`), docs (README status, 004/FR-012 and 011/FR-008 notes).

## Complexity Tracking

No violations to justify.
