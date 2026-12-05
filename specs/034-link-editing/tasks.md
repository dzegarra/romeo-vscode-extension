# Tasks: Release planner, part 3 (Link editing)

**Input**: [spec.md](spec.md), [plan.md](plan.md). **Tests**: pure-module tests ride with their module (FR-010, constitution VI), on 032's four-process fixtures; the old tests are ported with the old process names replaced.

**Format**: `[ID] [P?] [Story] [UI:…] description`. Port source = OLD `vscode-azdo-workitems` (spec, "Old files").

## Phase 1: Setup

- [ ] T001 Check on the test organization (five projects): Related and Duplicate writes, remove-one-type plus add-another in one PATCH, a longer cycle (A→B→C, then C→A) refused, and whether a link-only write raises `rev`. Record as API-WI-26 in docs/azure-devops-api.md (plan, Constitution V). Code the writes only after this.

---

## Phase 2: Foundational (blocks both stories)

- [ ] T002 Pure core: port `plannerLinkMenu` and `plannerLinkWrites` as `src/core/planner/linkEdits.ts` (kinds and `KindOffer` with `late`/`off`, cycle check, menu entries per target, direction order by start day, `LinkEdit` → JSON Patch ops after a fresh read: `test /rev`, `remove /relations/{i}`, `add /relations/-`) with ported tests; add Related links between drawn cards (duplicates never) to `src/core/planner/links.ts` (FR-001, FR-003, FR-005, FR-006, plan Data).
- [ ] T003 Writes and undo: new plan kind `link` in `src/store/plannerWriter.ts` (one fresh read of the patched item with `$expand=relations`, one PATCH, host re-checks self/outside plan/already there/cycle, nothing written when the link is gone); `link` field on the Change line; undo in `src/core/planner/undo.ts` resolved on a fresh read, conflict line when gone or replaced; `src/store/plannerStore.ts` patches the model's links in place and resends `plan` (FR-006, FR-007, plan Decisions). Tests with recorded answers of the four processes; `noProcessNames` covers the new modules.

**Checkpoint**: a link edit can be planned, written and undone from tests.

---

## Phase 3: User Story 1 - Draw a new link between two cards (P1) 🎯 MVP

**Goal**: handle drag from a card onto another opens the link card; the choice writes one link.

**Independent Test**: spec US1 (drag A→B across cadences, pick "#B first, then #A", arrow appears, Undo removes it).

- [ ] T004 [US1] Host: messages `linkDrop` → `linkOffers`, `linkWrite`, `cancelLink` in `src/views/plannerPanel.ts` (offers from `linkEdits.ts`, nothing read, FR-008); `writeProgress`/`writeResult` as 032.
- [ ] T005 [P] [US1] [UI:port] Port OLD `LinkCard` as `src/webview/components/LinkCard/`: five kinds, red for `late`, off with reason, id tooltips (type/title, sprint/team, Feature; not loaded says so), writing and error states. Reference: OLD `LinkCard` stories. Self-check: ui-check
- [ ] T006 [P] [US1] [UI:port] Port OLD `LinkDragLayer` as `src/webview/components/LinkDragLayer/` (dashed line from the handle, lit target) and the handle on the right border of `PlanCardItem` (half outside, not clipped, not over the avatar; hidden when locked or while dragging). Reference: OLD `LinkDragLayer`, `PlanCardItem` handle (PLANNER-95). Self-check: ui-check
- [ ] T007 [US1] Port OLD `usePlannerLinkDrag` into `src/webview/planner/` and wire in `App`: edge scrolling on all four sides, Esc cancels, no drop on itself/Feature/Epic/empty board, link card open/close, handles and hover card hidden during a link drag (FR-002, FR-003, spec Edge Cases). Tests ported. Depends on T004–T006.

**Checkpoint**: US1 works alone.

---

## Phase 4: User Story 2 - Change or delete an existing link (P1)

**Goal**: native right-click menus convert or delete links; Related lines drawn.

**Independent Test**: spec US2 (Generic links on, Related line → "Make it a dependency…", earlier sprint first, one write on one item).

- [ ] T008 [P] [US2] [UI:port] Port the dotted Related lines of OLD `ArrowLayer` into `src/webview/components/ArrowLayer/` (rest, hover, option off) and "Generic links" (off by default, kept with the other options) into `src/webview/components/PlannerOptions/`; add `data-vscode-context` (`plannerLink`, `linkFrom`, `linkTo`, `planEditing`) on arrows, chevrons, Related lines and tags with `src/webview/contextMenu.ts`; none on roll-ups. Reference: OLD `ArrowLayer`, `PlannerOptions`. Self-check: ui-check
- [ ] T009 [US2] Menus and commands: `webview/context` entries and commands `romeo-azdo.planner.linkToDependency|linkToRelated|linkToDuplicate|linkDelete` in package.json (`when` `webviewId == 'romeo-azdo.planner' && planEditing`, not in the palette); handlers in `src/commands/plannerLinks.ts`; direction by `window.showQuickPick` (first choice per FR-005); conversion replaces the existing link in one PATCH; link gone → nothing written, message, reload (FR-004, FR-005, plan Decisions). Tests for the entries per target.
- [ ] T010 [US2] Check the new modules and the `webview/context` entries against the unlocked/locked states (no link entries when locked, spec US2 scenario 2).

---

## Phase 5: Polish

- [ ] T011 [P] Update docs/guide/release-planner.md (draw, convert, delete, Generic links, Undo) and the spec 034 status in specs/README.md.
- [ ] T012 Run the Checks of plan.md (1–6) on the test organization, plus `npm run check`; report any file over its size limit.

---

## Dependencies & Execution Order

T001 before T003's write code; T002 → T003 → (US1, US2). US2 needs T003 and T002 only, but shares `plannerPanel.ts` and `App` with US1, so run after US1. T007 depends on T004–T006; T009 on T002, T003, T008. UI ports (T005, T006, T008) have no design task (FR-009).

## Implementation Strategy

MVP = US1 after Phase 2 (draw a link). US2 adds editing of existing links. Polish last.

## Implement chats

- **Chat A**: T001–T003 (API check, pure core, writer, undo; one area, no UI). Move T001 to its own chat if the test organization work runs long.
- **Chat B**: T004–T007 (US1: host messages, LinkCard, drag layer, handle, drag hook; the same webview files).
- **Chat C**: T008–T012 (US2 and polish: Related lines, menus, docs, checks). Move T011–T012 to a fourth chat if heavy.

Each chat delegates its tasks to Sonnet sub-agents and commits at its end, with the tasks ticked.
