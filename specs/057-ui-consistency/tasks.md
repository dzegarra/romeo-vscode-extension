# Tasks: One set of controls and styles

**Input**: `specs/057-ui-consistency/` (spec.md, plan.md). Tests only where named. Cite FR ids and plan Decisions instead of restating them.

**Format**: `[ID] [P?] [Story] [UI:…] Description`. `[P]` = different files, no dependency on an open task. Every UI implementation task ends with "Self-check: ui-check". Every task that adds a control checks baby-ui first (CLAUDE.md, FR-006) and says so in the wrapper's README.

## Phase 1: Foundation (Tailwind + baby-ui, no visible change)

**Checkpoint**: stories and built webviews look the same as before (plan Check 1).

- [x] T001 Run `shoot-stories` on all stories and keep the "before" shots in the scratchpad (not in the repo). Add `tailwindcss`, `@tailwindcss/vite`, `tailwind-variants`, `tailwind-merge`, `clsx`, `@base-ui/react`; add them to the third-party notices (`check:notices`). Files: package.json, vite.config.mts, .storybook/main.ts
- [x] T002 Make `design/scripts` emit the `@theme` block (`tailwind-theme.css`, plan Decisions "Tailwind setup", FR-019) and write `src/webview/tailwind.css` (`@import "tailwindcss"`, `--color-*: initial`, baby-ui colour names set from our tokens, no `.dark`). Import it first in every `page.css` and in the Storybook preview. Files: design/scripts/, src/webview/tailwind.css, src/webview/\*/page.css, .storybook/preview.\*
- [x] T003 Add the `@/*` → `src/webview/*` alias and `components.json` (aliases `@/components/ui`, `@/lib`; keep the @aceternity registry). Run `npx @baby-ui/cli add` for button, toggle-group, badge, input, search-input, number-input, select, checkbox, switch, field; commit the source untouched. Files: components.json, tsconfig\*.json, vite.config.mts, .storybook/main.ts, src/webview/components/ui/, src/webview/lib/
- [x] T004 Compare the new shots with T001's; fix each difference (preflight, plan Decisions "Preflight"; drop it for the baby-ui resets if more than a handful break). Run `csp.test.ts` and a CSP story: no `<style>` injection, no web font or image (spec Edge Cases; a bad part falls back per FR-006). Files: src/webview/tailwind.css, csp.test.ts

---

## Phase 2: User Story 2 - Drift fails the check (P1) 🎯 MVP

**Goal**: drift stops now; the baseline only shrinks (FR-008–FR-011).

**Independent Test**: add a raw `<button>` and `padding: 10px` to a component: `npm run check` fails with both findings and their replacements; remove them: it passes.

- [x] T005 [US2] Write `scripts/check-styles.mjs` with the TSX, class and CSS rules, the `style-ok` escape and the replacement hints (plan Decisions "TSX rule", "Class rules", "CSS rules", "Replacement hint"), plus `--write-baseline`. Runs in under 5 s, no network. File: scripts/check-styles.mjs
- [x] T006 [P] [US2] Write `scripts/check-styles.test.ts`: each rule, the allowed literals, the three baseline rules (exceeds, new file, stale count), `components/ui/` checked only for arbitrary colours. File: scripts/check-styles.test.ts
- [x] T007 [US2] Run `--write-baseline` once into `design/style-baseline.json`, add `check:styles` to `check` in package.json. This is the only run that adds to the baseline. Files: design/style-baseline.json, package.json

**Checkpoint**: plan Check 2 passes.

---

## Phase 3: User Story 1 - One approved catalogue (P1)

**Goal**: one approved set per family, built once, shown on "Design system / Catalogue".

**Independent Test**: the catalogue page shows every approved variant × size × state, both themes, 300 and 700 px, and matches the boards.

- [ ] T008 [US1] Inventory (sub-agent, read-only): per family, each distinct look in use today (file, story or screen, size, padding, radius, type, colours) and its nearest baby-ui component. Write it to the scratchpad and hand it to the four design tasks. Not committed.
- [x] T009 [P] [US1] [UI:variant] Design the button family board "Catalogue · Buttons" (`/ui-design`, ui-designer, Opus, dark; 700 px + a 300 px strip). Reference: baby-ui Button + Toggle Group on our tokens beside the inventory (FR-001, FR-002). Owner approves; record the board link here. Approved 20 Dec 2026: board "Catalogue · Buttons", page Sprint sidebar, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL. Kit sm 32 is our default, xs 24 the compact size (icon buttons 32 and 24); chips 20 px with badge text; selected Toggle Group segment is a blue tint (accent-soft fill, accent text) set by className on our wrapper.
- [x] T010 [P] [US1] [UI:variant] Design the badge and chip board "Catalogue · Badges": tones, sizes, removable and clickable chips, what happens to the ten badge-likes and to Marker (FR-001, FR-004). Approved 2026-12-20: board "Catalogue · Badges", page Sprint sidebar, <https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL>. Heights 20 and 16 px; radius-xs labels, radius-full counts and chips; RefBadge and PlanBadge are wrappers. New TYPE steps `badge` 10.5/14 and `badge-sm` 10/12 (the spacing board's `micro` is also 10/12: merge them in the implement chat).
- [x] T011 [P] [US1] [UI:variant] Design the form board "Catalogue · Forms": text, search, number, select, checkbox, switch, field, in the states of plan's UI table (FR-001, FR-003). Owner approves; record the link here. Approved 20 Dec 2026: board "Catalogue · Forms", page Sprint sidebar, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL. Fields and selects kit sm 32 (xs 24 in toolbars); checkbox and radio 16, switch 20×36 (kit default); one focus look plus error (danger edge + message); people picker as a kit checkbox list; baby-ui spacing and type per T012.
- [x] T012 [P] [US1] [UI:variant] Design the board "Catalogue · Spacing and type": panel padding, section gap, row gap, dialog button row, every TYPE step in use, any new semantic token (FR-001, FR-005). Owner approves; record the link here. Updates `design/tokens.ts` only after approval. Approved 20 Dec 2026: board "Catalogue · Spacing and type", page Sprint sidebar, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL (tokens --panel-pad, --section-gap, --row-gap; TYPE page, micro; --radius-2xs). Revised 20 Dec 2026: forms, kit cards and dialogs use baby-ui's own spacing at every width (label→control 8, control→hint 8, field→field and section→section 28, legend→first field 12, kit card padding 16, dialog padding 24 with the kit radius, footer 24 above, end-aligned, gap 8); lists, cards and panels take kit spacing too (people picker as a kit checkbox list, our cards with kit card padding 16, Details sections as kit Card + Table rows, popovers with Field sm); our tokens only where the kit sets none (page padding, gaps between sections and cards, toolbars). Type: our TYPE steps over the kit's (list and panel headers caption caps, FieldLegend only in forms; hints, descriptions, errors and field labels meta; popover labels and card titles title; badges 10.5/14); kit input text 13/18 via wrapper className: check in implement.
- [x] T012b [P] [US1] [UI:variant] Design the board "Catalogue · Menus and tabs": baby-ui Dropdown Menu, Split Button and Tabs beside the ActionBar split and menus, PlannerHeader release menu, TeamLinksMenu, DetailsTaskRow state menu, ActivityRules known values and SidebarTabs (FR-001). Approved 20 Dec 2026: board "Catalogue · Menus and tabs", page Sprint sidebar, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL. Menu size follows its trigger (default rows 30 under sm 32, sm rows 28 under xs 24); no surface edge, shadow-pop; drawn check in fg, accent-soft tint only on rows that report a state; SplitButton primary or secondary sm 32; known values: menu surface with a Field xs filter, in the flow; SidebarTabs on kit Tabs underline sm with the kit's 200 ms slide, label weight fixed, no hover fill. Built in T018 (Catalogue "Menus and tabs"); the board is deleted from the canvas.
- [x] T013 [US1] [UI:variant] Implement the button family: wrapper `Button` (and segments) over `ui/button` and `ui/toggle-group`, narrowed to the approved variants and sizes; delete its CSS module and unapproved variants with their stories (FR-002, FR-006, FR-015). Reference: T009 board. Files: src/webview/components/Button/. Self-check: ui-check
- [x] T014 [P] [US1] [UI:variant] Implement `Badge` tones and `Chip` over `ui/badge`; turn MetaBadge, PlanBadge, TeamBadge, ZzBadge, CoverageBadge, SnoozedChip, SprintChip, FilterChip into tones or thin style-free wrappers, or delete them with their stories (FR-004, FR-015). Reference: T010 board. Files: src/webview/components/{Badge,Chip,MetaBadge,PlanBadge,TeamBadge,ZzBadge,CoverageBadge,SnoozedChip,SprintChip,FilterChip,Marker}/. Self-check: ui-check
- [x] T015 [P] [US1] [UI:variant] Implement `TextField`, `Select`, checkbox/radio/switch and `Field` wrappers over the baby-ui form parts (install baby-ui `radio-group` and `date-picker` first), each with label, hint, error and disabled states at its button's height (FR-003). Reference: T011 board. Files: src/webview/components/{TextField,Select,Field}/. Self-check: ui-check
- [x] T016 [US1] [UI:new] Design the catalogue page layout with `/ui-design` (the four approved boards on one page, dark, 300 and 700 px strips); owner approves; record the link here (depends on T009–T012). Approved 20 Dec 2026: board "Catalogue page", page Sprint sidebar, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL. Theme follows the Storybook toolbar (ui-check opens dark and light); one story per section (Buttons, Badges, Forms, Spacing and type).
- [x] T017 [US1] [UI:new] Implement `Catalogue.stories.tsx` "Design system / Catalogue": every approved variant × size × state, both themes through the Storybook theme toolbar, 300 and 700 px, one story per section: Buttons, Badges, Forms, Spacing and type (FR-007). Reference: T016 board. When the stories land, delete the five catalogue boards from the canvas: the stories are the reference. Self-check: ui-check (depends on T013–T016). File: src/webview/components/Catalogue.stories.tsx. Done 20 Dec 2026; the five catalogue boards are deleted from the canvas. Not in the stories: hover and pressed (no way to force them), a focus column for fields, the split button (baby-ui `button-group` is not installed) and the boards' screen demos (T018 onward).

**Checkpoint**: plan Check 4 passes.

---

## Phase 4: User Story 3 - The sidebar uses only the catalogue (P2)

**Goal**: sidebar files reach zero baseline entries (FR-012).

**Independent Test**: no sidebar entry left in `design/style-baseline.json`; ui-check on sidebar stories (300 px, both themes) finds no mismatch.

For each task: migrate raw controls to the catalogue, CSS values to tokens (FR-005), keep `aria-*`, `title`, `data-testid` and handlers (FR-014), lower the baseline with `check-styles --write-baseline` (it only lowers), run `npm run test:changed`.

- [x] T018 [US3] [UI:variant] Shared components used by the sidebar and the panels (everything in `src/webview/components/` with a baseline entry that is not a board-internal file or a catalogue file): SearchBox, PeoplePicker, IterationPicker, AddTaskRow, PeriodSelect, MoveDialog, EstimateCard, SharedCapacity, ConfirmDialog, banners, cards, rows. Reference: Catalogue page. Self-check: ui-check. Files: src/webview/components/. Done 20 Dec 2026. Added on the way: `Button` passes DOM props and a ref (Radix `asChild` triggers), plus `title`, `haspopup`, `ariaLabel`, `testId`; `Segments` over `ui/toggle-group` (owed by T013); `Menu`, `MenuList`, `Tabs`, `SplitButton` over baby-ui `dropdown-menu`, `tabs`, `split-button` (T012b); ReactNode labels and `layout` on `CheckboxField`/`RadioField`; size tokens `--overlay`, `--dialog`, `--sheet`, `--menu-min`, `--bar-h`, `--measure` (owner approved). Whole-card buttons and the SearchBox's animated input are `style-ok`. Panel-only components (Details, Capacity, Planner, Timeline) keep a few layout entries for Phase 5.
- [x] T019 [P] [US3] [UI:variant] Migrate the Now tab and the PRs tab. Reference: Catalogue page. Self-check: ui-check at 300 px, both themes. Files: src/webview/myWork/ (Now, PRs), src/webview/popover/
- [x] T020 [P] [US3] [UI:variant] Migrate the Work tab, its filters and pickers. Reference: Catalogue page. Self-check: ui-check at 300 px, both themes. Files: src/webview/myWork/ (Work). T019–T020: the tab files had no findings of their own; their controls came with T018, and the sidebar screenshot baselines were regenerated for the approved tab look.
- [x] T021 [US3] Confirm no sidebar file remains in `design/style-baseline.json`; fix leftovers. Done: `myWork/`, `popover/` and the shared components the sidebar uses have no entries.

**Checkpoint**: Checks 3 (sidebar part) and 5 (sidebar) pass.

---

## Phase 5: User Story 4 - The panels use only the catalogue (P2)

**Goal**: panel files reach zero entries except the board-internal list (FR-013).

**Independent Test**: only board-internal files remain in the baseline; ui-check on panel stories (700 px, both themes) finds no mismatch.

Same per-task rules as Phase 4.

- [x] T022 [P] [US4] [UI:variant] Migrate Details (work item details). Reference: Catalogue page. Self-check: ui-check at 700 px. Files: src/webview/details/
- [x] T023 [P] [US4] [UI:variant] Migrate Timeline headers, toolbars, options panels and dialogs; toggles and segments become the catalogue's (US4-2). Board internals keep their entries (plan Decisions "Board-internal files"). Self-check: ui-check at 700 px. Files: src/webview/timeline/
- [x] T024 [P] [US4] [UI:variant] Migrate the Capacity planner toolbar, PlannerOptions, CapacitySettings, ActivityRules and Sync dialog; button rows match Move (US4-1). Fold buttons and menus in board files are migrated; geometry stays. Self-check: ui-check at 700 px. Files: src/webview/planner/
- [x] T025 [P] [US4] [UI:variant] Migrate Structure (`structure/App`) and Glossary. Self-check: ui-check at 700 px. Files: src/webview/structure/, src/webview/glossary/
- [x] T026 [US4] Check `design/style-baseline.json` lists only the board-internal files of plan Decisions (SC-002); fix leftovers.

**Checkpoint**: Checks 3 and 5 pass.

---

## Phase 6: User Story 5 - The rule is written down (P3)

**Goal**: design-system, architecture, constitution and ui-check carry the rule (FR-016, FR-017).

**Independent Test**: ui-check on a story with a hand-styled button reports it as off-catalogue.

- [x] T027 [P] [US5] Update docs/design-system.md (catalogue link replaces "Approved reference components" for these families, closed "Gaps" removed, US5 rule, Tailwind theme and baby-ui rule) and docs/architecture.md (Styling row, library paragraph). Files: docs/design-system.md, docs/architecture.md
- [x] T028 [P] [US5] Add the constitution IX bullet (controls only from the catalogue; a new variant is approved and added first), bump to 1.6.0. File: .specify/memory/constitution.md
- [x] T029 [P] [US5] Make ui-check compare stories with the catalogue and report a control that matches no variant (FR-017); try it on a story with a hand-styled button. File: .claude/agents/ui-check.md

---

## Phase 7: User Story 1 - The rest of what baby-ui has (P2)

**Goal**: tooltips, spinners, skeletons, messages, avatars, the days-off calendar and the hover cards come from baby-ui (SC-001, FR-006). Requested by the owner 21 Dec 2026. Out: Progress, LoadMeter, Fold, Breadcrumb, pickers, board internals.

**Independent Test**: no `@radix-ui` import is left; the Catalogue shows the new families; ui-check finds no mismatch.

- [x] T031 [US1] Delete the unused `EpicColourPicker` and `ConfirmDialog`; toolbar segments and Timeline pickers take the compact 24 px of the buttons beside them (FR-002); `DaysOffPopover` on `ui/popover`. Files: src/webview/components/{ScopeToggle,CapacityHeader,DaysOffCalendar}/, src/webview/timeline/App.tsx
- [x] T032 [US1] [UI:variant] Design the board "Catalogue · Feedback and people" (`/ui-design`, dark, 700 px): tooltip, spinner, skeleton, alert (Banner, SprintOverlapNotice, StateBar strips), avatar, days-off calendar; each beside today's look. Approved 21 Dec 2026: boards "Catalogue · Feedback" and "Catalogue · People", page Explorations, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL. Owner's changes to the boards: spinners stay blue (`link`), not the text's colour (on a filled button they take its text colour). Messages have no edge and titles in the text colour; calendar days are 32 px circles; arrow keys move between days.
- [x] T033 [US1] [UI:variant] `Hint` and StateBar's tooltips on baby-ui `tooltip`; drop `@radix-ui/react-tooltip` and its notice. Reference: T032 board. Self-check: ui-check (depends on T032). Files: src/webview/components/{Tooltip,StateBar}/, package.json
- [x] T034 [US1] [UI:variant] One spinner and one skeleton (baby-ui `spinner`, `skeleton`) in place of the per-component keyframes. Reference: T032 board. Self-check: ui-check (depends on T032). Files: src/webview/components/{StateBar,ViewState,PlannerSkeleton,PickerPopover,DetailsLayout,PhaseTimeline}/ and the modules with a `spin` keyframe
- [x] T035 [US1] [UI:variant] Banner, SprintOverlapNotice and StateBar's strips on baby-ui `alert`; keep `role="status"` where it is today (FR-014). Reference: T032 board. Self-check: ui-check (depends on T032). Files: src/webview/components/{Banner,SprintOverlapNotice,StateBar}/
- [x] T036 [P] [US1] [UI:variant] `AvatarFace` on baby-ui `avatar`; sizes, name hue, photo and fallback logic stay. Reference: T032 board. Self-check: ui-check (depends on T032). File: src/webview/components/Avatar/
- [x] T037 [P] [US1] [UI:variant] `DaysOffCalendar` on `ui/calendar` (`mode="multiple"`), the day statuses as modifiers; Save, Cancel and Esc as today. Reference: T032 board. Self-check: ui-check (depends on T032). File: src/webview/components/DaysOffCalendar/
- [x] T038 [US1] Add the new families to the Catalogue page and design-system.md, then delete the T032 board from the canvas (depends on T033–T037). Files: src/webview/components/Catalogue.stories.tsx, docs/design-system.md
- [x] T039 [US1] Browser tests that pin today's hover card behaviour before the change: delay and grace, pointer into the card, keyboard focus, Escape giving the focus back without reopening, Tab into the "+N" list, drag, scroll and press hiding the planner's card, no focus taken. Files: src/webview/components/{Popover,HoverCardHost}/
- [x] T040 [US1] [UI:variant] Design the board "Catalogue · Hover cards" (`/ui-design`, dark, 300 px): work item, person, "+N" list and capacity cards on baby-ui's popover surface, each beside today's look. Approved 21 Dec 2026: page Explorations, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL. No border, radius 10 px; the dark `--shadow-pop` gains `0 0 16px rgba(0,0,0,.5)` for every popup (option B).
- [x] T041 [US1] [UI:variant] `HoverCardHost` and `PopoverCard` on `ui/popover`. Reference: T040 board. Self-check: ui-check (depends on T039, T040). Files: src/webview/components/{HoverCardHost,Popover}/
- [x] T042 [US1] [UI:variant] `HoverPopover` on `ui/popover`; drop `@radix-ui/react-popover` and its notice; add the hover card to the Catalogue page and design-system.md; delete the T040 board. Reference: T040 board. Self-check: ui-check (depends on T041). Files: src/webview/components/{Popover,Catalogue.stories.tsx}, package.json, docs/design-system.md
- [x] T043 [US1] [UI:variant] The Changes panel of both planners on `PopoverPanel`, under its button: header, scrolling list, footer; Escape and a press outside close it. Owner skipped the canvas (21 Dec 2026). Reference: the Legend and Capacity settings panels. Self-check: ui-check. Files: src/webview/components/{ChangeLogPanel,CapacityHeader,PlannerHeader}/, src/webview/planner/
- [x] T044 [US1] [UI:variant] The new link's card on `ui/popover`, anchored to the target card; `LinkPlace` and its Escape listener go. No canvas, as T043. Self-check: ui-check (depends on T043, same files). Files: src/webview/components/LinkCard/, src/webview/planner/
- [x] T045 [P] [US1] [UI:variant] `PlanCardItem`: the estimate editor on `ui/popover`, the outside mark's popup on `HoverPopover`. No canvas, as T043. Self-check: ui-check. Files: src/webview/components/{PlanCardItem,PlanCard}/
- [x] T046 [P] [US1] [UI:variant] The Members capacity editors take the popover's own surface (no border, radius or background of their own). No canvas, as T043. Self-check: ui-check. File: src/webview/components/SharedCapacity/

---

## Phase 8: Polish

- [ ] T030 Run the Checks of plan.md (1–6; 6 by hand in the Extension Development Host). Run `npm run check` once, fix what fails, then commit.

---

## Dependencies

- Phase 1 → everything. T002 → T003 → T004.
- T005–T007 (guard) need only Phase 1; the rounds T008–T012 can run while it is built.
- T013–T015 each need their round (T009, T010, T011; T012 informs all). T017 needs T013–T016.
- Phases 4 and 5 need T017. T018 comes before T019–T020 and T022–T025.
- Phase 6 can start after T017; T029 needs the catalogue page.

## Implement chats

1. **Foundation + guard**: T001–T007 (same build files; the guard is independent but small).
2. **Rounds**: T008–T012, T016 (design only; owner approvals). Own chat so the approvals do not carry code context.
3. **Catalogue**: T013–T015, T017 (after the approvals).
4. **Sidebar**: T018–T021.
5. **Panels**: T022–T026 (details + timeline in one sub-agent batch, planner and structure/glossary in another).
6. **Docs**: T027–T029.
7. **Rest of baby-ui and close**: T031–T046, then T030.
