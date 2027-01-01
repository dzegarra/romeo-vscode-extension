# Implementation Plan: Glossary panel

**Branch**: `main` | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

## Summary

A read-only editor panel, **Romeo: Open glossary** (FR-001), that puts the names settings expect next to the names the web UI shows: fields per type in form order (US1), types and states plus each chosen team's board columns (US2), a search over all of it (US3), tags and picklist values (US4). It is a fourth webview page built like the timeline (014): its own Vite entry, a thin panel host, a store that gathers metadata the extension already reads (process model, 012's field and form readers) plus two new reads (boards, tags). The shaping (form order, column table, search) is pure in `src/core/glossary/`. The look is plain (owner, 2026-12-04: "only functional"): existing components and plain tables, no canvas, no new components.

## Technical Context

Only what this feature adds to docs/architecture.md:

- **Dependencies**: none new. Clipboard through `vscode.env.clipboard` (a message to the host), as Copy ID does.
- **Storage**: memory only. Field lists and forms reuse detailsStore's caches through the same readers (`projectFields`, `typeForm`, `typeFields`), so the Details panel and the glossary share them. Boards and tags: a new `glossaryStore` cache with the process-metadata time of 006.
- **Performance Goals** (FR-011, SC-004): cold open = project fields 1 + chosen type's fields and form 2 + tags 1 + per chosen team (board list 1 + one board per visible level). Process model and team backlog: cached (002, 003), 0. Warm open: 0. A search reads the fields and forms of types not loaded yet: 2 per type, at most 4 at a time (gateway concurrency).
- **Scale**: one project; up to ~25 types, ~150 fields per type, a few teams of 3–5 boards, hundreds of tags.

## Constitution Check

- I: every name comes from metadata (FR-002); code names only `System.*` where it must (none expected).
- II: each section loads and fails on its own (FR-004); a board that answers 400 (API-PROCX-15) is one line in its team's block.
- III: no write.
- IV: costs above; cached; reads only while the panel is open (no background refresh); Refresh is explicit (FR-012).
- V: boards (API-BOARD-1, -2), tags (API-WI-13), fields (API-WI-14, API-PROCX-20, -22, -24) are verified. Allowed values too (FR-008, API-PROCX-26, T001): `$expand=allowedValues` or `all` give them; `typeFields` must request one.
- VI: `core/glossary` pure, tested with recorded answers of the four processes (existing fixtures for types, fields and forms; new board and tag fixtures from T001).
- VII: nothing new leaves the extension.
- IX UI: owner's waiver of the design round (spec, Input); tokens only, every section handles loading, empty and error (table below).

**Gate**: passes.

## Project Structure

```text
src/core/glossary/                  # new, pure, each with *.test.ts
  fields.ts        # rows of a type: form order (012 parseForm groups) then the rest by label; kind from API-WI-14; required
  types.ts         # types with states, level of the first chosen team, hidden/disabled last
  boards.ts        # board blocks: levels in rank order, hidden levels out; column → state per type; split
  search.ts        # normalise (case, accents), filter every section, group field matches by type
  model.ts         # GlossaryModel, section states (loading | ready | error | empty)
src/azdo/endpoints/work.ts          # + boards(team), board(team, id) (API-BOARD-1, -2)
src/azdo/endpoints/wit.ts           # + projectTags (API-WI-13); typeFields gains allowedValues (if T001 confirms)
src/store/glossaryStore.ts          # new: gathers sections, caches boards and tags, Refresh, project change
src/views/glossaryPanel.ts, glossaryPanelHost.ts   # new: one panel, reveal if open (FR-001), messages
src/webview/glossaryProtocol.ts     # new: messages (below), with *.test.ts
src/webview/glossary/               # new page: main.tsx, App.tsx (sections and tables inline), page.css, Screens.stories.tsx, App.browser.test.tsx
vite.webview.glossary.mts           # new entry; package.json build, scripts/check-package.mjs page list
src/commands/glossary.ts            # new: romeo-azdo.glossary.open
src/extension.ts                    # wiring: readers shared with detailsStore
package.json                        # command, sidebar "…" menu entry
docs/guide/settings.md, team-rules.md, fill-field-values.md  # point to the glossary (FR-014)
docs/azure-devops-api.md            # API-PROCX-26 (T001)
```

**Structure Decision**: its own page and store, like the timeline, because it is a separate editor panel with its own lifecycle; detailsStore's readers are passed in, not its store, so the two caches are shared without coupling the panels.

**UI** (paths in docs/design-system.md):

| Component / screen                                                                                                                                                             | Path                   | Reference                           | States                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- | ----------------------------------- | ------------------------------------------------------------------------- |
| Glossary page: header (project name, SearchField, RefreshButton, status line), Fold sections, plain `<table>`s for fields, types/states, board columns; tags as a wrapped list | plain (owner's waiver) | existing components + design tokens | loading, no project, ready, section error, section empty, search no match |
| SearchField, Fold, TypeMarker, StateMarker, Badge, RefreshButton, ViewState                                                                                                    | reuse                  | Storybook                           | as built                                                                  |

## Decisions

- Command title "Open glossary" (category Romeo), next to "Open settings" in the sidebar "…" menu: the owner reaches it while editing settings; rejected a sidebar tab because the sidebar is 300 px and the tables need ≥600.
- Form order from 012's `parseForm` on the type's `xmlForm` (API-PROCX-22): it already works for system and inherited processes; rejected the process layout endpoint (API-PROCX-21, 400 on system processes).
- Fields of other types load on demand (picked or searched): a cold open stays at a few requests; rejected loading every type up front (2 × ~25 requests).
- Board columns read with the team's boards (API-BOARD-1, -2), not `cardSettings`: only the board gives `stateMappings` and `isSplit`.
- Search runs in the webview on the loaded model (FR-010), with a "Search all types" load of missing types started by the first search, shown as a loading line in Fields.
- Copy goes through the host (`vscode.env.clipboard`), which works under the strict CSP; the page shows "Copied <name>" in its status line (FR-009). No hover buttons.
- ui-check light: one run over the Screens stories, both themes, 600 px; no reference board.
- Reference names of types shown but marked secondary: settings take type names (spec, Assumptions).

## Data

```ts
interface GlossaryField {
  label: string;
  ref: string;
  kind: string;
  picklist: boolean;
  required: boolean;
  group?: string;
  values?: string[];
}
interface GlossaryType {
  name: string;
  ref?: string;
  color?: string;
  icon?: string;
  level?: string;
  hidden: boolean;
  disabled: boolean;
  states: { name: string; category: StateCategory }[];
}
interface BoardColumn {
  name: string;
  kind: "incoming" | "inProgress" | "outgoing";
  split: boolean;
  states: Record<string, string>;
}
interface BoardBlock {
  team: string;
  board: string;
  columns?: BoardColumn[];
  error?: true;
}
type Section<T> = { state: "loading" } | { state: "error" } | { state: "ready"; items: T };
interface GlossaryModel {
  project: string;
  types: Section<GlossaryType[]>;
  fields: Record<string, Section<GlossaryField[]>>;
  boards: Section<BoardBlock[]> | { state: "noTeams" };
  tags: Section<string[]>;
}
```

## Messages

- Host → page: `model` (whole GlossaryModel, sent on each section update), `copied { text }`, `connection { signedIn, project? }`.
- Page → host: `ready`, `pickType { name }`, `loadAllTypes`, `copy { text }`, `refresh`, `chooseTeams`, `signIn`, `chooseProject`.
- Command: `romeo-azdo.glossary.open`. No new setting.

## Checks

1. On each of the four test projects: open the glossary, pick the bug type; the fields match the web form's labels, order and reference names.
2. On the project with a "Code review" column: Board columns shows it mapped to Active for the requirement type.
3. Search "repro", "code review", a tag name: only matching rows remain; clear restores the view.
4. Click a reference name, paste into settings.json: the exact name; a `requiredFields` entry built from it flags an item.
5. Request log: a cold open costs at most FR-011's count; a second open costs none.
6. Dark and light themes at 600 px; Tab reaches every name and Enter copies it.
