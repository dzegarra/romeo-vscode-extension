# Implementation Plan: State category overrides

**Branch**: `039-state-category-overrides` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/039-state-category-overrides/spec.md`

## Summary

A new pure module, `core/process/stateCategories.ts`, parses `romeo-azdo.states.categories` and applies it to a `ProcessModel`. It mirrors `stateColors.ts`: same shape, same precedence, never mutates. `ProcessStore` applies it where it applies the colors today, categories first and colors second, on every model it gives out (FR-003, FR-004). Every consumer (sidebar, timeline, details, planner, glossary, rules, WIQL state lists) already reads categories from that model, so none of them changes.

On a setting change, the held models are adjusted again (the `recolor` path), and the views reload from the cache as they do for `resolvedCountsAsDone` (FR-006).

## Technical Context

**Performance Goals**: no new request (spec, "Requests"). A setting change costs at most what a change of `resolvedCountsAsDone` costs today: the lists are rebuilt, and a query whose state list changed is sent again. The process metadata is not read again.

**Scale/Scope**: a handful of entries; the override runs on every model read (a few types × ~10 states), as the colors do.

## Constitution Check

- I Any process: no state, type or category name in the code beyond the five categories. The setting is opt-in, empty by default. Pass.
- II Unknown means silent: an entry for an unknown type, state or category does nothing, with no message (spec edge cases). Pass.
- III Read first: nothing is written (FR-007). Pass.
- IV Budget: no request added. Pass.
- VI Pure logic: `stateCategories.ts` has no `vscode` import and is tested on the four fixture processes. Pass.
- IX UI: no UI. Pass.

## Project Structure

```text
src/core/process/
├── stateCategories.ts       # new: parseStateCategories, applyStateCategories (FR-001, FR-002, FR-005)
├── stateCategories.test.ts  # new: precedence, invalid entries, color by category, no mutation, four processes
└── model.ts                 # StateInfo.categoryOverridden?: true (doc line)
src/store/processStore.ts    # colored() → adjusted(): categories, then colors; a second raw-setting reader
src/store/processStore.test.ts  # override + recolor round trip; removal brings the original back
src/vscode/settings.ts       # stateCategories(), affectsStateCategories(e)
src/extension.ts             # ProcessStore gets the reader; config handler (FR-006)
package.json                 # the setting's contribution
docs/guide/settings.md       # FR-008
```

**Structure Decision**: the module sits next to `stateColors.ts`, its twin. `ProcessStore` stays the one place where the user's state settings meet the metadata, as the owner asked ("in the data layer").

**UI**: No UI.

## Decisions

- **Order: categories, then colors.** The category step sets the category color (FR-005), and an explicit `states.colors` entry then replaces it, so FR-005's "a `states.colors` entry always wins" holds by construction. Rejected: one combined parser, because it would couple two settings that change separately.
- **Color by category (FR-005)**: the color comes from the first state, in process order, of the same type whose category in the Azure DevOps model is the target category, other than the state itself. The new state does **not** get `overridden: true`: that flag means "the user picked this color", and the timeline uses it to draw the "custom" look (`notStartedLook`). The new flag `categoryOverridden: true` marks the change instead (tests, and a later glossary hint if wanted).
- **The cached model stays pristine** (FR-004): `ProcessStore` already keeps `pristine` and the `origins` WeakMap for `recolor`. `recolor(model)` now reapplies both settings from the pristine model. The method names stay (`recolor`, `myWork.recolor`, `detailsStore.recolor`) to keep the diff small; their doc comments say "the user's state overrides (categories and colors)".
- **The team backlog stays on the pristine model.** `buildTeamBacklog` reads no category, and its cache would otherwise hold a value tied to a setting.
- **Setting change (FR-006)**: `affectsStateCategories(e)` runs the colors branch (`myWork.recolor()`, `detailsStore.recolor()`), then the `affectsDone` branch (`reloadList()`, `detailsPanels.update()`, `timelinePanel.update()` when open), and `plannerStore.refresh()` when the planner is visible. `reloadList` rebuilds the queries from the adjusted model, so a changed state list is sent again. Rejected: `processes.clear()` plus a full Refresh, because it would read the process metadata again (SC-003).
- **The parser is shared logic**: `stateColors.ts` and `stateCategories.ts` both walk `{ project: { type: { state: value } } }` and look up project+type, project+`*`, `*`+type, `*`+`*`. Move that walk and the lookup into a small helper, `stateOverrides.ts` (`parseStateMap(raw, validate)`, `lookupState(map, org, project, type, state)`), used by both. Rejected: copying it, because the precedence would then live in two places.
- **Category values** are matched case-insensitively against the five names and stored in their canonical spelling (`inprogress` → `InProgress`).
- **Glossary**: it reads the same model and shows the effective category with no marker. Rejected for now: a marker, because it would be a UI change and the owner asked for no UI work.

## Data

```ts
// model.ts
interface StateInfo {
  // …
  /** The category comes from `romeo-azdo.states.categories`, not from Azure DevOps (039). */
  categoryOverridden?: true;
}

// stateCategories.ts
export type StateCategoryOverrides = ReadonlyMap<string, StateCategory>; // key: project, type, state
export function parseStateCategories(raw: unknown): StateCategoryOverrides;
export function applyStateCategories(
  model: ProcessModel,
  overrides: StateCategoryOverrides,
  org: string,
  project: string,
): ProcessModel; // the same model when nothing applies
```

## Messages

- Setting `romeo-azdo.states.categories`: object, default `{}`, scope `window`, next to `states.colors` (order 3). Its schema gives the value an `enum` of the five categories, and its `markdownDescription` names the Ready-to-test example and says it changes this extension only.

## Checks

1. On the owner's project, add `"<org>/<project>": { "Bug": { "Ready-to-test": "Completed" } }`: a Ready-to-test bug leaves Working on, goes to the closed fold, and is drawn in Done's color, with no reload.
2. Sprint progress and the timeline count it as done; its successor no longer shows it as an open predecessor.
3. Change state… on a bug describes Ready-to-test as "Completed".
4. Add a `states.colors` entry for Bug / Ready-to-test: that color wins.
5. Remove the override: the bug returns to Working on, in its Azure DevOps color. The request log shows no process metadata read.
6. With the setting empty, the four test projects show what they showed before.
