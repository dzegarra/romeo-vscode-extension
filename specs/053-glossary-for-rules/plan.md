# Implementation Plan: Glossary for rules

**Branch**: `053-glossary-for-rules` | **Date**: 2026-12-16 | **Spec**: [spec.md](spec.md)

## Summary

Rewrite the Glossary page (030) around the names Romeo's settings take: a header with the process (and its parent), one foldable block per work item type with a States table grouped by category and a Fields table, Tags, and all of the project's Teams, with a copy button next to every name a setting accepts (FR-008). The panel, command, host, search box, Refresh and sign-in states stay. Board columns and their reads go (FR-012), with the type picker, the level column and the field kind, required mark and values in the page. One new read: the organization's process list (API-PROCX-1), for the parent name of an inherited process.

## Technical Context

Only what this feature changes in docs/architecture.md:

- **Dependencies**: none new.
- **Storage**: memory. The process list joins glossaryStore's `QueryCache` (process-metadata time of 006, keyed per organization); teams come from teamStore's cached `allTeams`; fields, forms and tags as today.
- **Performance Goals** (FR-012, SC-004): open, warm = tags 1 (cached after the first open) + process list 1 if inherited and not cached; process name 0 (the project read of 001); process model and teams 0 (cached). Unfolding a type: project fields 1 (once) + type fields 1 + form 1, cached. Removed per open: 1 + levels board reads per followed team.
- **Scale**: one project; up to ~25 work item types, ~150 fields each, ~50 teams, hundreds of tags.

## Constitution Check

- I: every name comes from metadata (FR-002 to FR-007); category names are the five `StateCategory` values the settings take, not process names.
- II: header parts, each type block, Tags and Teams load and fail on their own (FR-010).
- III: no write.
- IV: fewer requests than 030 (above); no background reads; Refresh is explicit.
- V: process list (API-PROCX-1, fixture `_org/processes.json` already recorded), project process name (API-ORG-2), teams (003), the rest as in 030. No unverified fact.
- VI: `core/glossary` stays pure and tested with recorded answers.
- IX UI: owner's waiver (spec, Input): existing components, design tokens, every state below.

**Gate**: passes.

## Project Structure

```text
src/core/glossary/
  model.ts         # GlossaryModel reshaped (Data); BoardBlock, BoardColumn, level, kind/required/values out of the page model
  types.ts         # no level; states keep `categoryOverridden`; + statesByCategory(type) rows with rowspan
  levels.ts        # new: groupByLevel(types, levels) → level groups + other
  process.ts       # new: processLabel(templateName, typeId, processes) → { name, parent? }
  boards.ts        # deleted (+ test)
  search.ts        # filterBoards out; filterTypeBlocks(query, types, fields) keeps matching state/field rows per type
  fields.ts        # unchanged (fill and texts use it); the page shows label + reference name only
src/azdo/endpoints/process.ts      # + processes(org) (API-PROCX-1)
src/azdo/endpoints/work.ts         # boards(), board() deleted if no other caller (only the glossary uses them)
src/store/connectionStore.ts       # Connection + templateName (API-ORG-2)
src/store/glossaryStore.ts         # no boards; teams = all project teams; process header; loadType(name) on unfold
src/webview/glossaryProtocol.ts    # messages (below) + test
src/webview/glossary/App.tsx       # header, type blocks, States/Fields tables, Tags, Teams, copy buttons
src/webview/glossary/Screens.stories.tsx, App.browser.test.tsx
src/extension.ts                   # wiring: allTeams, processes reader, templateName; boards readers out
specs/030-glossary-panel/spec.md   # rewritten in place (CLAUDE.md): FR-003, -005 to -008, -011, US1, US2, US4, SC-004
docs/guide/*.md                    # wording: "work item type"; Board columns mentions removed
```

**Structure Decision**: same modules as 030; the only new file is `core/glossary/process.ts`, pure, so the label rule is tested without the store.

**UI** (paths in docs/design-system.md):

| Component / screen                                                                                                    | Path                   | Reference                           | States                                                                                                                 |
| --------------------------------------------------------------------------------------------------------------------- | ---------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Glossary page: header with process, work item type blocks (States, Fields tables), Tags and Teams lists, copy buttons | plain (owner's waiver) | existing components + design tokens | loading, no project, ready, inherited header, block loading, block fields error, section error, empty, search no match |
| SearchBox, Fold, TypeMarker, StateMarker, Badge, RefreshButton, ViewState, Button (`icon`, glyph `copy`)              | reuse                  | Storybook                           | as built                                                                                                               |

## Decisions

- Copy is a `Button variant="icon" icon="copy"` with label "Copy <name>" next to the name (FR-008); replaces 030's click-on-text `CopyName`. Enter and Space come with the real `<button>`. Rejected a new CopyButton component: Button's icon variant already is one.
- Category cell spans its rows with `rowSpan` in a plain `<table>`; the category shown is the one after 039's overrides (the model already applies them); an overridden state gets a `Badge` "Changed by setting" whose tooltip names `romeo-azdo.states.categories`.
- Parent process: one `GET _apis/work/processes` per organization (API-PROCX-1), cached; the project's `templateTypeId` is matched by `typeId`; parent = the entry whose `typeId` is the `parentProcessTypeId`; a system process (parent all zeros) has none. Rejected `GET _apis/work/processes/{id}`: it gives the parent's id, not its name (2 requests).
- Process read only for the header: a failure drops "(inherits …)" silently (FR-010); a missing `templateName` drops "Process:" (edge case).
- Teams: `teamStore.allTeams` (003, cached), names sorted as the list answers; **Copy all** sends one `copy` with names joined by `\n`. Rejected followed teams: rules can target any team (owner).
- Backlog levels (FR-003, owner 2026-12-16): membership from the process (`behaviors` of API-PROCX-2, already read for the process model; carry each type's default behavior id into `ProcessModel`), names and order from the default team's cached `TeamBacklogModel` (processStore), matched by the types each level lists; Bug and other types without a behavior go to "Other work item types", Bug with the note. Pure `groupByLevel(types, levels)` in `core/glossary/levels.ts`. Rejected `GET …/processes/{id}/behaviors`: a new, unrecorded read for names the cached team configuration already has.
- Blocks start folded; unfolding sends `loadType`, which reads that type's fields (as `pickType` did). Fold state of sections and blocks in `vscode.setState` (FR-001).
- Search: a block whose name or reference name matches stays whole; otherwise it keeps its matching state rows (with their category cell) and field rows, and unfolds; blocks without a match are hidden. The first search still sends `loadAllTypes`.
- Boards code is deleted, not hidden: `core/glossary/boards.ts`, its test, `boards()`/`board()` in work.ts if unused elsewhere, the glossary board fixtures, the `chooseTeams` message and the "Choose teams" action.
- Field order and fallback as 030 (form order, then by label); kind, required and values stay in `GlossaryField` for fill (029) but are not drawn.
- ui-check: one run over the Screens stories, both themes, 700 px; no reference board.

## Data

```ts
interface GlossaryModel {
  project: string;
  process?: { name: string; parent?: string }; // undefined: not known
  types: Section<GlossaryType[]>;
  fields: Record<string, Section<GlossaryField[]>>; // read on unfold or search
  tags: Section<string[]>;
  teams: Section<string[]>; // every team of the project
}
interface GlossaryType {
  name: string;
  referenceName?: string;
  color?: string;
  icon?: string;
  hidden: boolean;
  disabled: boolean;
  states: { name: string; category: StateCategory; color?: string; categoryOverridden?: true }[];
}
// core/glossary/types.ts
function statesByCategory(
  t: GlossaryType,
): { category: StateCategory; states: GlossaryType["states"] }[];
// core/glossary/process.ts
function processLabel(
  name: string | undefined,
  typeId: string,
  list: readonly { typeId: string; name: string; parentProcessTypeId?: string }[] | undefined,
): { name: string; parent?: string } | undefined;
```

## Messages

- Page → host: `loadType { name }` replaces `pickType`; `chooseTeams` removed; `ready`, `loadAllTypes`, `copy`, `refresh`, `signIn`, `chooseProject` unchanged.
- Host → page: unchanged (`model`, `copied`, `connection`).
- Command, settings: unchanged.

## Checks

1. Agile and Agile Custom: header reads "Process: Agile" and "Process: Agile Custom (inherits Agile)".
2. Scrum, Product Backlog Item: States groups New and Approved under one Proposed cell; no Resolved row; copy "InProgress" pastes exactly that.
3. Agile, Bug: Fields lists Repro Steps with `Microsoft.VSTS.TCM.ReproSteps`; its copy button copies it.
4. Basic: Teams lists every team, Past, Future and Gap included; Copy all pastes one per line.
5. Search "repro": only Bug's block, unfolded, with the one row; Tags and Teams say "No match".
6. Output log on a warm open: no board read; at most tags and the process list.
