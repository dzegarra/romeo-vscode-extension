---
description: "Tasks of 012: work item details panel"
---

# Tasks: Work item details panel

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/messages.md](contracts/messages.md), [contracts/settings.md](contracts/settings.md), [quickstart.md](quickstart.md)

**Tests**: included. Constitution VI asks for pure logic tested on the four processes; SC-001, SC-003 and SC-004 are test criteria. A test task comes before its implementation and must fail first.

**Organization**: by user story. US1 (open and read) is the MVP; US2 (state move) is the second P1. US3 and US4 are P2, US5 is P3.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 … US5
- **[UI:new] / [UI:port] / [UI:variant]**: the path from the plan's UI table. Per docs/design-system.md every path, port and variant included, is drafted on the canvas and approved by the owner before its code: **T006 blocks every UI task**. Wherever a state's name is written next to its ring (state bar, task badge and its menu, activity, side column), `StateMarker` is mounted with `ringOnly`, or the name shows twice. Each UI task loads the `frontend-design` skill, reads docs/design-system.md, names its reference, uses tokens only, writes stories for every state of the plan's UI table, and ends with "Self-check: ui-check".
- Paths are from the repository root. Tests sit next to their module (`*.test.ts`, `*.test.tsx`).
- Code never names a type, state, level or process-specific field (constitution I): levels by category id, states by category, fields by role or metadata.
- Commit at the end of each phase (solo project, on `main`).

---

## Phase 1: Setup

**Purpose**: settings, commands, the new page's entry and the shared types.

- [x] T001 Add to `package.json`: the commands `romeo-azdo.details.open` ("Azure DevOps: Open work item…"), `romeo-azdo.details.openCard` and `romeo-azdo.details.pin` (both `commandPalette` `when: false`); the `webview/context` menu entry Open on sidebar cards (`romeo-azdo.details.openCard`, `when` on the card's `data-vscode-context` key); and the settings `romeo-azdo.details.designLinkHosts` (string[], default `["figma.com"]`), `romeo-azdo.details.beforeCompletion.fields` (string[], default `[]`), `romeo-azdo.details.beforeCompletion.tags` (string[], default `[]`), `romeo-azdo.details.confirmStateMove` (enum `"never"` | `"completedOrRemoved"` | `"always"`, default `"completedOrRemoved"`) (contracts/settings.md).
- [x] T002 [P] Add `detailsSettings()` and `affectsDetails(e)` to `src/vscode/settings.ts`. Keep the normalizing part pure and tested in `src/vscode/settings.test.ts`: an unknown `confirmStateMove` is `"completedOrRemoved"`; hosts are lower-cased, a leading `www.` dropped, empty entries removed; non-string entries of the lists are dropped.
- [x] T003 [P] Create `src/core/details/inputs.ts` with the plain types of data-model.md: `DetailsInputs` (every field of its table, `activity?`, `pending?` as `{ kind: "state", to } | { kind: "addTask" }`, `error?` as `{ kind: "conflict" } | { kind: "refused", message }`) and `DetailsSettings`. No import of `vscode` or `src/azdo`.
- [x] T004 [P] Create `src/webview/detailsProtocol.ts`: `DetailsViewModel` and its parts exactly as data-model.md lists them (`status`, `header`, `stateBar`, `richText[]`, `track?`, `actions`, `branches[]`, `children`, `beforeCompletion`, `dependencies`, `fields[]`, `activity`, `nav`), the host → page `state` message, and the page → host union of contracts/messages.md (`ready`, `open`, `back`, `pin`, `moveState { to, rev }`, `addTask { title, taskType? }` (not `type`, which is the discriminator), `action`, `openWeb { id? }`, `openLink { url }`, `reload`, `activityVisible`) with a validator `parseDetailsMessage(raw): DetailsMessage | undefined`. Test it in `src/webview/detailsProtocol.test.ts` (unknown type, missing or wrong-typed payload, a non-integer `id` or `rev` → `undefined`), as `src/webview/protocol.test.ts` does for the sidebar.
- [x] T005 [P] Build the page `details` (`src/webview/details/main.tsx`) as its own view: an IIFE build takes one input, so `vite.webview.mts` exports `webviewConfig(view, entry, first)` and `vite.webview.details.mts` builds `details.js` and `details.css` into `dist/webview` (the `build` script runs both), and a placeholder `main.tsx` that renders nothing, so the build passes.

---

## Phase 2: Foundational (blocks every story)

**Purpose**: the designs, the fixtures, and the pure assembly every story extends.

- [x] T006 Design the panel on the canvas's **Explorations** page with `/ui-design`, **with Opus** (a sub-agent doing it runs with `model: opus`), at 640 and 1100 px in the dark and light themes, with generic data (no organization, team or process names of the old project). It covers every row of the plan's UI table: `DetailsLayout` (two columns, one column when narrow, pinned), `DetailsHeader`, `StateBar` (current, hover tooltip, confirming, writing, refused, unknown state, Removed), `RichText` (folded long text, image placeholder, image as link), `ActionBar` (each next step, Checkout menu, ⋯), `Track` wide, `BranchList` (port of old `BranchRows`), `TaskRow` with a state button and the Add task row, `ActivityList` with kind chips, `BeforeCompletion`, `DependencyList`, `FieldList`, `WorkItemCard` (id link, hover Open icon), and the loading, unreadable and signed-out states. References: the old canvas's Details page (docs/design-system.md, Old project), the sidebar canvas (Track, TaskRow, WorkItemCard), the approved components. The owner approves explicitly; record here the board names, their page and the canvas link. **No UI task starts before this approval.** _Approved by the owner on 2026-11-26. Canvas: Sprint sidebar (<https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL>), page **Details panel** (`#page-details`). Boards: `explore-details-1100-dark` and `explore-details-1100-light` (the page, a listed item), `explore-details-640-dark` (narrow, not listed), `explore-details-parts-dark` and `explore-details-parts-light` (every component's states). Read a board's source with the Artifact tool (`read`, `path: project/<board>.dc.html`). Decisions: the state bar is one wrapping row of the type's states, current raised with `accent-line`; the panel title is 20/26 600 (a new type step); the wide Track is markers on a line with names and notes; at 640 px the side column falls below the main column._
- [x] T007 [P] Extend `scripts/record-fixtures.mjs` (GET only) and record, for basic, agile, scrum and cmmi: the updates of one item with a state change and a PR link (`test/fixtures/<project>/workitem-updates.json`, API-WI-19); the card settings of the first team's boards of the requirement level and of one portfolio level, each board named by its backlog level's id from the team's backlog configuration, never by a level name (`teams/<team>/cardsettings-<level id>.json`, API-BOARD-9); confirm the id works as `{board}` on all four projects and add the result, with the date and the four projects, to API-BOARD-9 in `docs/azure-devops-api.md` (constitution V); the fields of the requirement type and of the bug type with `$expand=all` and their process rules (`type-fields/<type>.json`, `type-rules/<type>.json`, API-PROCX-20); one item with a description holding an organization image, the item's parent, children and a predecessor link (in `workitems.json` if already there). Add hand-written answers taken from API-WI-16/17/18 in `test/fixtures/_org/writes/`: a 200 state move, a 412 `TestPatchOperationFailedException`, a 400 `RuleValidationException` with `RuleValidationErrors`, a 200 child creation. Update `test/fixtures/manifest.json` and `test/fixtures/index.ts`; `test/fixtures/privacy.test.ts` must pass (no personal data). _Done 2026-11-26 (`record-fixtures --details`; re-run it after a full recording). The backlog level's id works as `{board}` on the four projects. No item of the test organization has an organization image in its description: T013 and T018 test images with synthetic HTML; seed one in the test organization before quickstart row 1._
- [x] T008 [P] Test `src/core/details/viewModel.test.ts`: `buildDetailsViewModel(inputs)` on a recorded item of each of the four projects gives `status: "ready"`; no `item` with a signed-out connection gives `signedOut`; an item that cannot be read gives `unreadable` and no other part (US1 scenario 8); `nav` comes from the host's flags. Parts not built yet are empty, and later tasks extend this test.
- [x] T009 Implement `src/core/details/viewModel.ts` (T008): the assembly, calling one builder per part (T011–T017 and later stories plug in here). Pure.

**Checkpoint**: designs approved, fixtures recorded, an empty view model builds on the four projects.

---

## Phase 3: User Story 1 - Open an item and read it (Priority: P1) 🎯 MVP

**Goal**: from a card's id, its hover Open icon, its context menu Open, the status bar item, a link in the panel or "Open work item…", the panel shows the header, the state bar (read only), the rich text, the children and the Details box. Back and Pin work. A listed item costs at most 1 request.

**Independent Test**: quickstart rows 1–3 on the four projects.

### Tests for User Story 1

- [x] T010 [P] [US1] Test `src/core/details/stateBar.test.ts` on the four processes: the type's states in metadata order (API-PROC-9; Basic: To Do, Doing, Done); Removed-category states left out unless the item is in one (scenario 4); a state not in the metadata is listed by name with no colour and no warning (scenario 5); `current` marks the item's state; `tooltip` is "Move #12 from Active to Resolved" (names come from the data, not the code).
- [x] T011 [P] [US1] Test `src/core/details/header.test.ts`: breadcrumb from the parent (none with no parent or an unreadable one); type name, colour and icon from 002; badges from `cardSettings` for the item's type in card order, skipping the fields the header already shows (`System.Id`, `System.Title`, `System.AssignedTo`, `System.Tags`, `System.State`) and fields with no value; no card settings → no badges, tags only; sprint name with `current` from 003's sprints; design links = links of the description whose host is a `designLinkHosts` entry or one of its subdomains (`www.figma.com` matches `figma.com`, `notfigma.com` does not), labelled by their text, deduplicated (FR-002, FR-003).
- [x] T012 [P] [US1] Test `src/core/details/richText.test.ts` (research R6): keeps exactly the allow-list (`p`, `div`, `br`, `b`, `strong`, `i`, `em`, `u`, `s`, `code`, `pre`, `ul`, `ol`, `li`, `h1`–`h6`, `blockquote`, `table`, `thead`, `tbody`, `tr`, `th`, `td`, `a[href]`, `img[src]`); `a` only with http, https or mailto (`javascript:` dropped, its text kept); `script`, `style`, `iframe`, `object` removed with their content; every `style`, `class`, `id`, `on*` attribute removed; nested lists, entities, unclosed tags and an empty field (→ hidden) handled; no regex over the whole document.
- [x] T013 [P] [US1] Test `src/core/details/images.test.ts`: `imageSources(html, orgHost)` lists the `img` sources on the organization's host (`dev.azure.com/{org}` and `{org}.visualstudio.com`); `embedImages(html, dataUris)` puts the data URI in place of each downloaded source, and replaces every other image (another host, a failed download) by a link to its URL; nothing else changes.
- [x] T014 [P] [US1] Test `src/core/details/fields.test.ts` (FR-006): area, iteration, the role fields of 002/FR-007 present on the type, created and changed (by whom, when), then the other non-rich-text fields with a value, labelled from field metadata (API-WI-14); a role field the process lacks is left out (edge case); `html` fields are never listed here.
- [x] T015 [P] [US1] Test `src/core/details/children.test.ts` (children mode only; tasks mode is T052): rows from the child links (`System.LinkTypes.Hierarchy-Forward`) with type, title, state colour and assignee, in id order; unreadable children left out silently; an Epic lists its children of the next level on the four processes (Independent Test).

### Implementation for User Story 1

- [x] T016 [US1] Implement `src/core/details/stateBar.ts` (T010), `header.ts` (T011), `richText.ts` (T012), `images.ts` (T013), `fields.ts` (T014) and `children.ts` (T015), and plug them into `viewModel.ts`. Pure; one module per file. Delegate as two runs: stateBar, header, fields and children first, then richText and images.
- [x] T017 [US1] Add to `src/azdo/endpoints/work.ts` `cardSettings(gateway, project, team, boardId)` (API-BOARD-9; `boardId` is the id of the backlog level of the item's type, from the team's backlog configuration of 002, never a level name: constitution I) and to `src/azdo/endpoints/wit.ts` `imageAsDataUri(gateway, url)`: it refuses, before any request, a URL whose host is not the organization's (`dev.azure.com/{org}` or `{org}.visualstudio.com`), so the token never goes to another host (constitution VII); then a GET through the gateway (feature `details`) of a binary answer, refused unless `Content-Type` is `image/*` and the body is at most 10 MB, returned as `data:<type>;base64,…`; add binary answer support to `src/azdo/gateway.ts` if it has none, keeping its logging rules (constitution VII). Request tests with a fake transport next to the existing ones, including: a URL of another host sends no request.
- [x] T018 [US1] Create `src/store/detailsStore.ts` with `src/store/detailsStore.test.ts` (research R5): `open(id)` takes the item and its linked items from `MyWorkStore` first, then reads the missing ids in **one** batch (`readWorkItems` of `src/azdo/batch.ts`, `$expand: relations`, `errorPolicy: "omit"`, 200 per request); the process model of another project once through `processStore` (002/FR-011); card settings per project, team and backlog level (the level of the item's type in the followed team's backlog configuration; no followed team or no level → none, so tags only) and field metadata per project, for one hour; organization images after the first draw, kept in the disk cache by URL (006/FR-005); `refresh(visibleIds)` reads in one batch the visible items and their linked items that the sidebar's cycle did not bring, and nothing when none is visible (FR-016); emits `DetailsInputs` per id. Tests with a fake gateway count requests: a listed item with all its linked items in the sidebar → **0**; a listed item → at most **1** (SC-001); another item → at most **2** plus one process model; a hidden panel → 0 at a cycle; a deleted item → `unreadable` at the next refresh.
- [x] T019 [US1] Create `src/views/detailsPanels.ts` with `src/views/detailsPanels.test.ts` (research R9, data-model PanelSet): one reused `WebviewPanel` (`ViewColumn.Active`, `retainContextWhenHidden: false`, the strict CSP of `src/views/shell.ts`) with a history (open pushes, Back pops); Pin moves the current item to a new pinned panel and the reused one goes back in its history or closes when empty; opening a pinned id reveals its panel; closing a pinned panel forgets it; links of a pinned panel open in the reused one; visible ids from `onDidChangeViewState`; no serializer (nothing restored at start-up). Validates page messages with `parseDetailsMessage` and routes `ready`, `open`, `back`, `pin`, `reload`, `openWeb`, `openLink` (http/https only, `vscode.env.openExternal`). Tests with a fake panel factory for the reuse, Back and Pin rules.
- [x] T020 [US1] Create `src/commands/details.ts`: `romeo-azdo.details.open` (an `id` argument, or an input box accepting digits only), `romeo-azdo.details.openCard` (the id from the card's context), `romeo-azdo.details.pin`; any item, whoever it is assigned to (scenario 3).
- [x] T021 [US1] Sidebar opens the panel (FR-001, 004/FR-012 change): add `openDetails { id }` to `src/webview/protocol.ts` (with its test in `protocol.test.ts`) and route it in `src/views/myWorkView.ts` / `src/commands/sidebar.ts` to `romeo-azdo.details.open`; the existing `open` (browser) stays for See in Azure DevOps.
- [x] T022 [US1] Status bar click opens the panel (011/FR-008 step-2 switch): in `src/vscode/statusBarItem.ts`, `romeo-azdo.statusBar.open` for one item runs `romeo-azdo.details.open <id>` instead of revealing or opening the browser; the pick list's choice does the same. Update its tests.
- [x] T023 [US1] Wire in `src/extension.ts`: create the details store, the panel set and the commands, dispose them, connect the store to the sidebar's refresh cycle (006/FR-006) and to `affectsDetails`; signed out → the panels show `signedOut` (edge case). `DetailsStore` deps to supply (T018): `followedTeam` from `teamStore` + `processStore.teamBacklog`; `projectRef` (the connection's `templateTypeId` for its project, one read for another); `refresh(visibleIds)` from the cycle; `loadImages(id, imageSources(html, org))` after the first draw; the header's `webUrl` (the view model has no organization URL).
- [x] T023b [US1] Forget a closed panel's data: `DetailsPanels` reports a closed id (no other panel showing it) and the wiring calls `detailsStore.forget(id)` and drops its image requests. Test in `detailsPanels.test.ts`.
- [x] T024 [P] [US1] [UI:new] Implement `DetailsLayout` in `src/webview/components/DetailsLayout/` (main column, side column, one column under the board's breakpoint, pinned mark, Back) and the page states with `ViewState`/`Banner` (loading, unreadable, signed out). Reference: T006's Details page board. Self-check: ui-check _The pinned look (accent tint, filled pin; not on the board) approved by the owner on 2026-11-26._
- [x] T025 [P] [US1] [UI:new] Implement `DetailsHeader` in `src/webview/components/DetailsHeader/` from `Breadcrumb`, `TypeMarker`, `Badge`, `Avatar`, `Button` (no parent, no assignee, no badges, design links, long title). Reference: T006's header board. Self-check: ui-check
- [x] T026 [P] [US1] [UI:new] Implement `StateBar` in `src/webview/components/StateBar/` with `StateMarker` and `Tooltip`, in its read states (current, hover tooltip, unknown state, Removed); a click posts `moveState` but the interaction states come in T036. Reference: T006's state bar board. Self-check: ui-check
- [x] T027 [P] [US1] [UI:new] Implement `RichText` in `src/webview/components/RichText/`: renders the sanitized HTML into a container, styles its elements with tokens only, folds long text, shows a placeholder of the image's size until its data URI arrives, sends link clicks as `openLink`; hidden when empty. Reference: T006's rich text board. Self-check: ui-check
- [x] T028 [P] [US1] [UI:new] Implement `FieldList` in `src/webview/components/FieldList/` (the Details box; empty → hidden). Reference: T006's side column board. Self-check: ui-check
- [x] T029 [P] [US1] [UI:variant] Add to `WorkItemCard` in `src/webview/components/WorkItemCard/`: the id as a link (`openDetails`), an Open icon on hover and focus, and `data-vscode-context` for the context menu Open; a click elsewhere keeps 010's unfold (scenario 1). Reference: T006's card board and the approved `WorkItemCard` stories. Self-check: ui-check
- [x] T030 [US1] Create the page `src/webview/details/`: `main.tsx`, `App.tsx` (draws the view model, posts `ready`, saves scroll and folds with `vscode.setState`), `page.css` (tokens only), `Screens.stories.tsx` at 640 and 1100 px with Agile, Scrum and custom-process data, and `App.browser.test.tsx` (renders each status, a link posts `open`, Back posts `back`). Add the new components and the panel's data to `design/previewMeta.ts` and `design/data.ts`. `src/webview/csp.test.ts` must pass. Depends on T024–T028. Reference: T006's Details page board. Self-check: ui-check

**Checkpoint**: quickstart rows 1–3 pass on the four projects; the request log shows at most 1 request for a listed item. MVP.

---

### Fixes after US1 (owner review, 2026-11-27)

Unpin, choose a project without the organization prompt, the project name as the sidebar title and the loading state on a project switch are done (commit ef2a7c2). The rest changes the UI (FR-002, FR-006, FR-017, FR-021).

- [x] T030a [US1] Design the fixes on the canvas with `/ui-design` (Opus). _Approved by the owner on 2026-11-27. Canvas: Sprint sidebar (<https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL>), page **Details panel** (`#page-details`), boards `explore-details-fixes-dark` and `explore-details-fixes-light`: dates, header with area and iteration, Details box, breadcrumb, loading skeleton, pin toggle._
- [x] T030b [P] [US1] Pure `src/core/details/dates.ts` (FR-021): the short text and the full moment, local time, a date-only variant; tests for each step of the board's table, year boundary included.
- [x] T030c [P] [US1] Pure `src/core/details/form.ts`: parse a type's `xmlForm` (Details tab: `Group` labels, `Control FieldName`, skip `LinksControl`, `DeploymentsControl`, `LabelControl`, `WorkItemLogControl`, `AttachmentsControl`; strip `&` accelerators) on the fixtures `test/fixtures/*/type-layout/*-xmlform.json` of the four processes and the inherited ones. Then `buildFields` (FR-006): form groups, History, identity fields as people, the rest as `more`; no form → today's plain list; area and iteration leave the box.
- [x] T030d [US1] Store and endpoint: read `GET {project}/_apis/wit/workitemtypes/{type}` once per project and type (feature `details`), keep the parsed form with the process model; ancestors one batch per missing level (FR-002, reuse `missingAncestors`); header model gets `breadcrumb[]`, `area` and `iteration` (last segment and full path). Tests in `detailsStore.test.ts` and `header.test.ts`.
- [x] T030e [US1] [UI:variant] `DetailsHeader` (every ancestor, area and iteration on the sub-header line with tooltips), `FieldList` (groups, `Avatar` rows, dates with `Tooltip`, Show N more fields / Show fewer fields, fold kept in the page state), the loading skeleton in `DetailsPageState`; stories for each state of the board. Reference: T030a's boards. Self-check: ui-check
- [x] T030f [US1] [UI:variant] `Breadcrumb` `titles="all"` in the details header: every parent with its title; ancestors stop at 220 px, the nearest parent shortens first, tiles and ids stay, one line; the cards keep ids only. _Approved by the owner on 2026-11-27: canvas page **Details panel**, boards `explore-breadcrumb-titles-dark` and `-light`._ Stories `Rows/Breadcrumb` AllTitles, AllTitlesLong, AllTitlesNarrow.

## Phase 4: User Story 2 - Move the state (Priority: P1)

**Goal**: a click on a state moves the item (with the FR-019 confirmation), with a revision test; refusals show Azure DevOps' message; the sidebar and status bar follow at once.

**Independent Test**: quickstart row 4 on Scrum.

### Tests for User Story 2

- [x] T031 [P] [US2] Extend `src/core/details/stateBar.test.ts` (FR-019): `confirm` is false for every state with `never`; true only for Completed and Removed categories with `completedOrRemoved`; true for every state but the current with `always`; `writing` and `refused` come from `pending` and `error`; the current state is not clickable.
- [x] T032 [P] [US2] Test `updateState(gateway, project, id, rev, to)` in `src/azdo/endpoints/witWrites.test.ts` on T007's write fixtures (API-WI-16/17): the patch is exactly `[test /rev, replace /fields/System.State]` and nothing else (FR-020); 200 → the item; 412 → `{ kind: "conflict" }`; 400 `RuleValidationException` → the first `RuleValidationErrors[].errorMessage`, else `message`; 403 → Azure DevOps' message (scenario 6).

### Implementation for User Story 2

- [x] T033 [US2] Add the confirmation rule to `src/core/details/stateBar.ts` (T031) and `updateState` to `src/azdo/endpoints/wit.ts` (T032), feature `details`.
- [x] T034 [US2] Add `moveState(id, to, rev)` to `src/store/detailsStore.ts` with tests: optimistic (applies the state, emits, writes once); the answer becomes the item (no read after, research R1); on refusal restores the previous item and sets `error`; a second move while one is in flight is ignored (scenario 5); success updates `MyWorkStore`'s copy so the sidebar card and the status bar item follow without waiting (FR-008); the reused panel and a pinned tab on the same id both update (edge case).
- [x] T035 [US2] Route `moveState` in `src/views/detailsPanels.ts` to the store with the `rev` the page sent; a conflict shows Reload, which posts `reload`.
- [x] T036 [US2] [UI:new] Add to `StateBar` its interaction states: inline confirmation "Move #12 to Done?" with Confirm and Cancel (Cancel writes nothing), writing, refused (Azure DevOps' message in a `Banner`), conflict with Reload; stories for each. Reference: T006's state bar board. Self-check: ui-check _Done 2026-11-27. As the board draws them: refused and conflict are inline strips (not `Banner`), the confirm button says Move, a refusal has Dismiss. The refusal text does not name the target state (the model carries the message only)._

**Checkpoint**: quickstart row 4 passes on Scrum with each `confirmStateMove` value.

---

## Phase 5: User Story 3 - Track and the next step (Priority: P2)

**Goal**: a listed item shows its track, the highlighted next step, Checkout with its menu, ⋯, and its branches; the buttons run 007 and 008's flows. A not-listed item shows branch names only.

**Independent Test**: quickstart row 5 on Agile.

### Tests for User Story 3

- [x] T037 [P] [US3] Test `src/core/details/actions.test.ts` (research R8), reading 010's `TrackModel` from `buildTrack`: no linked branch → `createBranch`; a branch not checked out and no PR → `checkout` primary; checked out and no PR → `createPullRequest`; a draft → `publish`; a published PR → `openPullRequest` with its id and the others in `more`; several PRs → 010's `followedPullRequest`; `checkout.menu` is `["deleteBranch"]` when a branch exists; `more` always has `reload` and `openWeb`; not listed → no track and no primary.
- [x] T038 [P] [US3] Test the branch part in `src/core/details/branches.test.ts`: a listed item's branches from 007 `BranchFacts` (name, repository, checked out, ahead, behind); a not-listed item's from its relations (API-DEV-1, `parseArtifactLink`) by name only (FR-010).

### Implementation for User Story 3

- [x] T039 [US3] Implement `src/core/details/actions.ts` (T037) and `src/core/details/branches.ts` (T038); plug `track`, `actions` and `branches` into `viewModel.ts` (track via `buildTrack` of `src/core/sidebar/track.ts`, not copied). _Done 2026-11-27. Checkout as the next step is `actions.checkout.primary: true` (no `primary`). Linked PRs that are not known → no next step (it could duplicate a PR). 007's facts carry no ahead/behind, so the rows leave them out. The branch and PR an action acts on come from `src/core/details/targets.ts`, read by both the buttons and the flows (`src/views/detailsTargets.ts`)._
- [x] T040 [US3] Give `deleteBranches` in `src/vscode/branchActions.ts` an optional branch to narrow it to one branch, keeping its checks (research R7); extend `branchActions.test.ts`.
- [x] T041 [US3] Route `action` in `src/views/detailsPanels.ts` (research R7): `createBranch` → `createBranch(deps, id)`; `checkout` → `checkOutBranch` with the item's branch; `createPullRequest` → `createPullRequest(deps)`; `publish` → `publishPullRequest(deps, key)`; `openPullRequest` → the PR's web page; `deleteBranch` → the narrowed `deleteBranches`. The panel refreshes from the stores after each flow.
- [x] T042 [P] [US3] [UI:variant] Add a wide density to `Track` in `src/webview/components/Track/`. Reference: T006's board and the approved `Track` stories. Self-check: ui-check
- [x] T043 [P] [US3] [UI:variant] Create `ActionBar` in `src/webview/components/ActionBar/` from `Button`: the highlighted next step, Checkout with its menu, ⋯ (each next step, PR published, running, disabled). Reference: T006's action bar board, `Button` stories. Self-check: ui-check
- [x] T044 [P] [US3] [UI:port] Port old `BranchRows` as `BranchList` in `src/webview/components/BranchList/` (old project `src/webview-shared/components/` or `src/views/*/webview/`, docs/design-system.md): its values mapped to tokens; generalize away fixed stations, branch naming rules and repository names; states none, checked out, ahead/behind, name only. Reference: T006's branch list board (redrawn port). Self-check: ui-check
- [x] T045 [US3] Add the track, action bar and branches to `src/webview/details/App.tsx` and the Screens stories. Self-check: ui-check _Done 2026-11-27. The track and action bar sit in one box for a listed item; any other item shows the ⋯ menu alone, right-aligned (owner, 2026-11-27); the Branches section is hidden with no branch, as the board draws it. Delete branch uses a trash glyph._

**Checkpoint**: quickstart row 5 passes on Agile; SC-005.

---

## Phase 6: User Story 4 - Before completion and dependencies (Priority: P2)

**Goal**: the side column lists what keeps the item from being completed, and its dependencies with a risk mark.

**Independent Test**: quickstart row 6 on CMMI.

### Tests for User Story 4

- [x] T046 [P] [US4] Test `src/core/details/beforeCompletion.test.ts` on the four processes: open predecessors from 005's `openPredecessors` (not Completed or Removed) with their assignee, first; then the empty required fields of research R3 (`alwaysRequired`, or a `makeRequired` rule under `when System.State = S` with S of the Completed category, minus fields a copy rule fills under the same conditions: ClosedDate, ClosedBy on the recorded rules); then the empty fields of `beforeCompletion.fields` (a field the type lacks is ignored) and the missing tags of `beforeCompletion.tags`; rules unknown → `alwaysRequired` only, silently; nothing → empty list (_Nothing in the way_).
- [x] T047 [P] [US4] Test `src/core/details/dependencies.test.ts` (FR-013): predecessors and successors with state and sprint; `risk` only when the predecessor is not Completed or Removed, both sprints are known and the predecessor's sprint ends after this item's starts; no sprint on either → no mark; unreadable linked items left out (scenario 4).

### Implementation for User Story 4

- [x] T048 [US4] Implement `src/core/details/beforeCompletion.ts` (T046) and `src/core/details/dependencies.ts` (T047); plug them into `viewModel.ts`. _Done 2026-11-27. `System.IterationId`/`AreaId` (always required, never in an item's fields) count as filled when their path has a value. A copy rule drops a field when all its conditions are among the make-required rule's. A Completed or Removed item lists nothing. Predecessor and dependency rows carry the state ring (`state`, `category`/`stateColor`)._
- [x] T049 [US4] Add `typeFields(gateway, project, type)` (`$expand=all`) and `typeRules(gateway, processId, witRefName)` (API-PROCX-20) to `src/azdo/endpoints/wit.ts` / `process.ts` with request tests; the store reads them once per type and process and caches them with the process model (24 h, 002/FR-011); the process id is `processTemplate.templateTypeId` (API-ORG-2); a refused read → rules unknown, silently. _Done 2026-11-27. `witRefName` is the type's `referenceName` from the process model (API-PROCX-20 note); rules wait for the process model._
- [x] T050 [P] [US4] [UI:new] Implement `BeforeCompletion` and `DependencyList` in `src/webview/components/BeforeCompletion/` and `src/webview/components/DependencyList/` (nothing in the way, items, risk mark, empty; a click opens the item). Reference: T006's side column board. Self-check: ui-check _Done 2026-11-27. Both boxes always show (empty: "Nothing in the way", "No predecessors or successors."), as the parts board draws them; a listed field or tag reads "on your list" below it._
- [x] T051 [US4] Add them to the side column of `src/webview/details/App.tsx` and the Screens stories. Self-check: ui-check

**Checkpoint**: quickstart row 6 passes on CMMI.

---

## Phase 7: User Story 5 - History and tasks (Priority: P3)

**Goal**: requirement-level and bug items list their tasks with a state button and Add task; the activity is read when scrolled to, five events then Show all, with kind chips.

**Independent Test**: quickstart row 7 on Basic.

### Tests for User Story 5

- [x] T052 [P] [US5] Extend `src/core/details/children.test.ts`: tasks mode when the type is at the requirement level (`Microsoft.RequirementCategory`) or in `Microsoft.BugCategory` and the team's task level is known, else children (scenario 1, edge case); each task's state button with the FR-019 rule of T033; `canAddTask` and `taskTypes` from `taskBacklog.workItemTypes` (002), several → listed. _Done 2026-11-27. Tasks mode when the type is in a requirement level of the team or in the process's bug types, and the task level has types; only children of a task-level type are listed. On Agile and CMMI a Bug is also a task-level type, so a story's Bug shows as a task. The task's states come from `stateOptions` of `stateBar.ts`, shared with the state bar._
- [x] T053 [P] [US5] Test `createChild(gateway, project, type, fields, parentUrl)` in `src/azdo/endpoints/witWrites.test.ts` (API-WI-18): title, the user's `uniqueName` as assignee, the parent's iteration and area, the `Hierarchy-Reverse` link, in one POST. _Done 2026-11-27. `fields` is `{ title, assignedTo, iterationPath, areaPath }`; every HTTP error is a refusal with Azure DevOps' message, as `updateState`._
- [x] T054 [P] [US5] Test `src/core/details/activity.test.ts` on T007's updates of the four projects and the recorded PRs (research R4, R10): state changes from `System.State` (date `System.ChangedDate`, the `9999-…` `revisedDate` ignored); PRs created and completed; pushes from iterations; votes from `VoteUpdate` threads; CI runs with result and duration; newest first; five then `showAll`; `kinds[]` (states, PRs with their pushes, reviews with the votes, CI; research R10) with counts and `selectedKind` filtering; year marks when events span two calendar years; an unreadable PR or build left out (scenario 5). _Done 2026-11-27. The model carries every event and the kinds with counts; the chosen chip and Show all are page state (`ActivityModel` lost `selectedKind`/`showAll`, gained `spansYears`). Push iteration 1 is the PR's creation and gives no event; a reset vote and an unfinished build give none. No CI test counts (nothing read gives them). Marks the board does not draw, accepted by the owner on 2026-11-27: CI passed a green check, canceled or partial a muted circle, approved with suggestions a green check, waiting for the author an amber clock, rejected a red cross; PR completed uses the PR icon._

### Implementation for User Story 5

- [x] T055 [US5] Implement the tasks mode in `src/core/details/children.ts` (T052), `createChild` in `src/azdo/endpoints/wit.ts` (T053) and `src/core/details/activity.ts` (T054); plug them into `viewModel.ts`. _Done 2026-11-27._
- [x] T056 [US5] Add `workItemUpdates(gateway, project, id)` (API-WI-6, paged by `$top`/`$skip` over 200) to `src/azdo/endpoints/wit.ts`, and `prBuilds` (API-BLD-2) to `src/azdo/endpoints/builds.ts` unless 008 already reads them (reuse `pullRequestIterations` and `pullRequestThreads` of `pullRequests.ts`). Request tests. _Done 2026-11-27. `pullRequestById` (API-PR-9, organization level) already existed and reads a linked PR from its id; `prBuilds` is new in `builds.ts`._
- [x] T057 [US5] Extend `src/store/detailsStore.ts` with tests: `addTask(id, title, taskType?)` writes once and adds the answer to the parent's children itself (the parent's `rev` does not change, API-WI-18), and to `MyWorkStore`'s copy of the parent's task rows when the parent is listed, so the sidebar shows it at once (research R2, FR-008); a task's state move uses `moveState`; `loadActivity(id)` on the first `activityVisible` only (nothing read before, scenario 3): 1 request for the updates and up to 3 per PR; past updates and completed PRs' answers go to the disk cache and are never read again; an active PR's answers stay in memory until the next cycle. _Done 2026-11-27. The activity reads 1 request for the updates and **4 per PR** (the PR itself, then iterations, threads, builds): the sidebar's facts do not carry the PR answer; the budget line of spec.md says so now. Updates are cached on disk by the item's `rev`, completed or abandoned PRs for good; an active PR's answers stay in memory until the next refresh. A parent that gained a task keeps its own copy over a held copy of the same `rev`. `MyWorkStore.applyChild` adds the task to the sidebar without a request._
- [x] T058 [US5] Route `addTask` and `activityVisible` in `src/views/detailsPanels.ts`; several task types → a QuickPick before the write (research R2). _Done 2026-11-27. The QuickPick shows with two or more task types; cancelled → nothing written. `moveState` with `id` moves that task._
- [x] T059 [P] [US5] [UI:variant] Add to `TaskRow` in `src/webview/components/TaskRow/` a state badge button (with the inline confirmation of T036) and an Add task row with an inline title input (writing, refused, adding, add refused). Reference: T006's board and the approved `TaskRow` stories. Self-check: ui-check _Done 2026-11-27. `DetailsTaskRow`, `AddTaskRow` and `TaskList` in the TaskRow folder; the sidebar `TaskRow` is unchanged. The menu opens below the pill (no flip-up); the list is not clipped (it would clip the menu), its first and last rows are rounded instead._
- [x] T060 [P] [US5] [UI:new] Implement `ActivityList` in `src/webview/components/ActivityList/` with `FilterChip` per kind (loading, empty, five then Show all, filtered, year marks, day of the week on a date's hover). Reference: T006's activity board. Self-check: ui-check _Done 2026-11-27. The chips are a small pill of the component, not `FilterChip` (a shown/hidden toggle, not a single choice). The page draws the heading. The day of the week is a `Hint` on the date._
- [x] T061 [US5] Add the tasks and the activity to `src/webview/details/App.tsx` (an `IntersectionObserver` posts `activityVisible` once) and the Screens stories; extend `App.browser.test.tsx`. Self-check: ui-check _Done 2026-11-27. The Tasks section shows with no tasks (Add task only) when a task can be added; the pills and Add task wait while a task write is in flight. The chosen chip and Show all are kept per item in the page state._

**Checkpoint**: quickstart row 7 passes on Basic.

---

## Phase 8: Polish & cross-cutting

- [x] T062 [P] Make sure `test/noProcessNames.test.ts` scans `src/core/details/`, `src/store/detailsStore.ts`, `src/views/detailsPanels.ts` and `src/webview/details/` (SC-003). _Done 2026-11-27. The test already scanned all of `src/`; it now also fails if any of these paths drops out of the scan._
- [x] T063 [P] A silence test in `src/core/details/viewModel.test.ts` (SC-004): on each of the four projects, an item linking a deleted item and a PR of an unreadable repository builds with those parts left out and no error or warning anywhere in the view model. _Done 2026-11-27. A deleted child, predecessor and successor and a PR left out of the activity: the model is `ready`, none of those ids appear, no text speaks of an error, and nothing goes to the console._
- [x] T064 [P] Docs: README status of the details panel; the 004/FR-012 and 011/FR-008 notes ("open the panel"); phase three step 2 marked done in `specs/README.md`; `docs/architecture.md` if the new area or store changes its data flow. _Done 2026-11-27. README status, 004/FR-012 and 011/FR-008 notes, `specs/README.md` (table and step 2, quickstart pending), `docs/architecture.md` (core/details, detailsStore, detailsPanels, detailsProtocol)._
- [x] T065 Run the `ui-check` agent on every new or changed component and on `Screens/Details` against T006's boards; fix what it reports; then the owner's Storybook fidelity check. _ui-check done 2026-11-27 on every component of 012 and Screens/Details, findings fixed (StateBar outlines only the target while writing and names it on a refusal; ActionBar arc spinner, 10 px paddings, ⋯ menu 220 px; RichText "Image: host/path" link; BranchList without icon, nothing when empty; skeleton sizes as classes). Owner decisions the same day: Before completion keeps its count; skeleton bars use `--hairline` in light; a not-listed item's ⋯ has Reload only (the header opens the web); below 560 px the page shows the compact track and the action bar wraps. The owner's Storybook fidelity check passed on 2026-11-27: the stories match the designs._
- [x] T066 `npm run check` passes; then the owner runs [quickstart.md](quickstart.md) rows 1–9 on the four test projects (F5) and the results are recorded here.

---

## Dependencies & execution order

- **Setup (T001–T005)**: none.
- **Foundational (T006–T009)**: after Setup. **T006 (design approval) blocks every `[UI:…]` task and every page task**; the non-UI tasks of the stories can start once T007–T009 are done, before T006 is approved.
- **US1 (T010–T030)**: after Foundational. Everything else builds on its store, host and page.
- **US2 (T031–T036)**: after US1.
- **US3 (T037–T045)** and **US4 (T046–T051)**: after US1; independent of each other and of US2, but T039/T048 (`viewModel.ts`), T045/T051 (`App.tsx`) and T049's store part (`detailsStore.ts`) edit shared files: run those one after the other.
- **US5 (T052–T061)**: after US1 and US2 (the task state button reuses the confirmation rule T033 and `moveState` T034, and the inline confirmation T036).
- **Polish (T062–T066)**: after the stories that are in scope.

Within a story: tests before implementation (they must fail first); core before store before host before page; a component before the page task that uses it.

## Parallel examples

- **US1 tests**: T010, T011, T012, T013, T014, T015 (one file each).
- **US1 components** (after T006): T024, T025, T026, T027, T028, T029, while T017–T023 go on.
- **US3 and US4** can run side by side after US1: T037/T038 with T046/T047, then T042–T044 with T050 (not their shared-file tasks, see above).

## Implementation strategy

1. Setup and Foundational; get T006 approved early, because it is the long pole. Meanwhile T007–T009, then the pure modules and the store of US1 (T010–T023).
2. US1's components and page (T024–T030), then **stop and validate** quickstart rows 1–3 on the four projects: MVP.
3. US2 (the second P1), validate row 4.
4. US3 and US4, validate rows 5 and 6; then US5, row 7.
5. Polish.

A few tasks per session, not the whole list (CLAUDE.md). Implementation goes to Sonnet sub-agents; the main chat reviews and runs `npm run check`.
