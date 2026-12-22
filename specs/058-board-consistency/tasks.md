# Tasks: One look for boards and tables

**Input**: `/specs/058-board-consistency/` (spec.md, plan.md)

**Tests**: no new test tasks. Existing tests pass unchanged (FR-009); shared pieces get stories (FR-010).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependencies)
- Every family task lowers `design/style-baseline.json` in the same commit (plan Decisions, Order).

## Phase 1: Research (US1, P1)

**Goal**: findings note that briefs the Board canvas round (FR-012–FR-014).

**Independent Test**: plan.md "Research" names at least 5 inspiration screens with links and at least 3 tools, each tool with adopt / borrow / reject.

- [x] T001 [US1] Research by a Sonnet sub-agent with web access: public product pages for board and table screens (Mobbin needs a paid plan), web search for Gantt, scheduler and grid tools, checked against FR-013's constraints. Write the note into plan.md "Research", at most about 4 KB (FR-014).
- [x] T002 [US1] Put any tool recommended for adoption to the owner. If accepted, amend spec.md and plan.md (FR-003, FR-007, Project Structure) before T003 (plan, Research gate).

**Checkpoint**: the note is reviewed and the owner has decided on tools.

---

## Phase 2: One approved board look (US2, P1)

**Goal**: the Board family approved on the canvas and shown in the catalogue.

**Independent Test**: "Design system / Catalogue" shows the Board family in both themes (700 px, tracks at 300 px) and matches the approved board.

- [ ] T003 [US2] [UI:variant] Design "Board family" with `/ui-design` (ui-designer, Opus, dark board, brief = Research note): three columns today / common set snapped to the scale / new proposal, each choice naming its source (FR-001, FR-002, FR-004). Owner approves. Record the board and its canvas link here.
- [ ] T004 [US2] [UI:variant] Create `src/webview/components/board/` with `axis.module.css`, `bar.module.css`, `card.module.css`, `lane.module.css` and a README, on tokens, to match T003's board (depends on T003; FR-003). Add a board token to `design/tokens.ts` only if the approved board says so (FR-004). Add the Board family to `src/webview/components/Catalogue.stories.tsx` for every state (FR-005). Reference: approved board. Self-check: ui-check

---

## Phase 3: The boards use the approved look (US3, P1)

**Goal**: every board draws from the shared pieces and tokens; no board file in the baseline.

**Independent Test**: ui-check on board stories (700 px; sidebar tracks 300 px; both themes) reports no mismatch with the Board family; baseline holds no board file.

- [ ] T005 [US3] [UI:variant] Tracks and strips: `StateBar`, `TrackBars`, `MiniTrack`, `ReleaseStrip`, `BranchLane` in `src/webview/components/` use `board/bar.module.css`; remove their baseline entries. Reference: Board family at 300 px. Self-check: ui-check
- [ ] T006 [US3] [UI:variant] Timeline family: `TimelineAxis`, `TimelineRow`, `TimelineChildRows`, `TimelineSection`, `TimelineCorner`, `ArrowLayer`, `DragLayer` use the shared axis, row, bar and layer CSS. Inline literals in `TimelineChildRows` and `TimelineSection` become CSS variables or `style-ok`. Remove their baseline entries. Reference: Board family at 700 px. Self-check: ui-check
- [ ] T007 [US3] [UI:variant] Capacity planner family: `PlannerAxis`, `PlannerBoard`, `PlanCard`, `LaneLabel`, `PersonSection` (and `DaysOffLayer` if listed) use the shared axis, card and lane CSS. Inline literal in `PersonSection` as in T006. Remove their baseline entries. Reference: Board family at 700 px. Self-check: ui-check
- [ ] T008 [US3] [UI:variant] `TeamsBoard`, `PeopleBoard`, `PhaseTimeline` use the shared row, bar and lane-label pieces (same type, avatar size and spacing as `LaneLabel`). Remove their baseline entries. Reference: Board family at 700 px. Self-check: ui-check
- [ ] T009 [US3] Remove any baseline entry still listed for a board file (`git grep` the baseline for `Timeline`, `Planner`, `Plan`, `Lane`, `Teams`, `People`, `Phase`, `Track`) and delete the stories of removed variants (FR-010). Run `npm run test:changed`.

**Checkpoint**: every board file has zero findings; drag, link, scroll and label-column resize behave as before.

---

## Phase 4: One table look (US4, P2)

**Goal**: baby-ui's Table in the catalogue and the Glossary's tables on it (owner, 2026-12-22: no canvas round; the Structure matrix keeps its own grid).

**Independent Test**: the catalogue shows the Table family in both themes; the Glossary stories show its tables on it; Glossary tests pass.

- [x] T010 [US4] [UI:variant] Install baby-ui's Table into `src/webview/components/ui/table/` (not edited). Add the `src/webview/components/Table/` wrapper (default variant, compact, not bordered; README, stories) and the Table family to `Catalogue.stories.tsx` (FR-006). Self-check: ui-check
- [x] T011 [US4] [UI:variant] `src/webview/glossary/App.tsx` states and fields tables on the wrapper; `page.css` keeps only fixed column widths, reference-name wrapping and the category cell's alignment (FR-007). Self-check: ui-check

---

## Phase 5: Guard and docs

- [ ] T013 Delete `design/style-baseline.json` and its code path in `scripts/check-styles.mjs` (and `scripts/check-styles.test.ts`): any finding fails (FR-008). Confirm that adding `padding: 10px` to `TimelineRow.module.css` fails `npm run check`.
- [ ] T014 [P] Update `docs/design-system.md` (remove the "Gaps" note and the baseline sentence; name the Board and Table families; State bars points to the catalogue for geometry) and `.claude/agents/ui-check.md` (compare board stories against the Board family and tables against the Table family) (FR-011). Edit 057's spec in place where it mentions the baseline (CLAUDE.md, specs describe what is implemented).
- [ ] T015 Delete the "Board family" board from the canvas (CLAUDE.md, canvas boards).
- [ ] T016 Run the Checks of plan.md; `npm run check` once before the commit; tick tasks with lowercase `[x]`.

---

## Dependencies

- T001 → T002 → T003. T004 needs T003; T005–T008 need T004 (T005 first, the smallest). T011 needs T010 (neither depends on the board work). T013 needs T009. T014 and T015 need T013.
- US3 does not depend on US4; US4 depends on nothing.

## Implement chats

Spec stages are separate chats (CLAUDE.md). Each chat starts from spec.md, plan.md and this file.

1. **Research and round**: T001–T003 (research, owner gate, the Board canvas round). No code. Approval is the exit.
2. **Board pieces and the small families**: T004, T005, T006 (shared CSS, catalogue Board family, tracks, Timeline; same files and the same approved look).
3. **Planner and People boards**: T007, T008, T009.
4. **Table and Glossary**: T010, T011.
5. **Guard, docs, cleanup**: T013–T016.
