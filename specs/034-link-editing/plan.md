# Implementation Plan: Release planner, part 3 (Link editing)

**Branch**: `main` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

## Summary

Port OLD (= `vscode-azdo-workitems`) `plannerLinkMenu`, `plannerLinkWrites`, `usePlannerLinkDrag`, `LinkCard`, `LinkDragLayer`, the card handle and the dotted Related lines onto 032's arrows. Pure link logic in `src/core/planner/linkEdits.ts`; writes as a new plan kind of 032's `plannerWriter` (one PATCH, one Changes group, undo through 033's relation undo); menus through VS Code's native `webview/context` with the shared `src/webview/contextMenu.ts` helper. What changes from OLD: `late` by days across cadences (032), no UX lane, link entries only in the planner's new menus (spec, "What changes").

## Technical Context

Only what this feature adds to docs/architecture.md and to 032's plan:

- **Performance Goals** (FR-008): a load costs nothing more (Related relations come in 032's relation batches). A link write or undo: one fresh read of one item (`$expand=relations`), one PATCH. The card, menus and pick lists read nothing.
- **Scale/Scope**: a release of about 300 cards and 400 links; cycle check over the loaded dependency links per new link (a DFS, well under a millisecond).

## Constitution Check

- I: only `System.LinkTypes.Dependency-*`, `Related`, `Duplicate-*` (API-PROC-10); cards are PBIs or Bugs by 032's levels; `noProcessNames` test covers the new modules.
- II: a link to an item outside the plan is changed or deleted only from its drawn stub or tag, never a target of a new link; a fresh read that does not find the link writes nothing.
- III: every write on an explicit action while unlocked (card choice or menu entry), with `test /rev` from a fresh read; the host checks again (self, outside the plan, already there, cycle).
- IV: Performance Goals. V: Related and Duplicate writes, and remove-one-type plus add-another in one PATCH, are not verified: T001 of implement checks them on the five projects and records API-WI-26 before the writes are coded (spec Assumptions). Also whether Azure DevOps refuses a longer cycle (A→B→C, then C→A).
- VI: kinds, checks, menu entries, direction order, planned writes and undo are pure, tested on 032's four-process fixtures.
- IX UI: all faithful ports (FR-009); menus and pick lists are native.

**Gate**: passes.

## Project Structure

```text
src/core/planner/
  links.ts          # (032 T028) + Related links between drawn cards; duplicates never drawn (FR-001)
  linkEdits.ts      # FR-003–FR-006: kinds offered for a pair with reasons, cycle check, menu entries
                    #   per target, direction order, the planned PATCH ops (OLD plannerLinkMenu, plannerLinkWrites)
  undo.ts           # + undo of a link edit (resolved against a fresh read, as 033's parent swap)
src/store/plannerWriter.ts   # new plan kind "link": fresh read → ops → PATCH → model in place (FR-007)
src/store/plannerStore.ts    # apply a link change to the model without reload; Generic links option
src/views/plannerPanel.ts    # messages, menu commands, QuickPick for direction (FR-005)
src/commands/plannerLinks.ts # the webview/context command handlers
src/webview/planner/         # usePlannerLinkDrag (OLD), App (link card, Esc, handles hidden while dragging)
src/webview/components/
  LinkCard/                  # port: five kinds, red/off with reason, id tooltips (FR-003)
  LinkDragLayer/             # port: dashed line from the handle, lit target (FR-002)
  PlanCardItem/              # + handle on the right border
  ArrowLayer/                # + dotted Related lines, data-vscode-context on arrows, chevrons, lines, tags
  PlannerOptions/            # + "Generic links" (off)
package.json                 # webview/context entries (webviewId == 'romeo-azdo.planner'), commands
docs/guide/release-planner.md
```

**Structure Decision**: one pure module for every link decision, as OLD's two, so its tests port in one place; the writer keeps one write path (032) with a new kind instead of a new writer.

**UI**:

| Component / screen            | Path | Reference                              | States                                                         |
| ----------------------------- | ---- | -------------------------------------- | -------------------------------------------------------------- |
| PlanCardItem handle           | port | OLD `PlanCardItem` handle (PLANNER-95) | hover while editing, hidden when locked or while dragging      |
| LinkDragLayer                 | port | OLD `LinkDragLayer`                    | over a target (lit), over nothing, scrolling                   |
| LinkCard                      | port | OLD `LinkCard`                         | all kinds on, `late` red, already there, cycle, writing, error |
| ArrowLayer: Related lines     | port | OLD `ArrowLayer` dotted lines          | rest, hover, option off                                        |
| PlannerOptions: Generic links | port | OLD `PlannerOptions`                   | on, off                                                        |

## Decisions

- **One PATCH on one item** (OLD decision; API-WI-22): the patched item is the one that receives the new relation (second item of a dependency, B of a Related, the duplicate), or, for a delete, the item the drawn end belongs to. Its fresh read gives `rev` and the index of the old relation; ops are `test /rev`, `remove /relations/{i}` (when converting), `add /relations/-`. Rejected: two PATCHes on two items, which could half apply.
- **Converting across items**: when the new relation goes on the other item than the one holding the old end (B→A Related made "#B first, then #A": the new end is on A), the remove still happens on A, since Azure DevOps lists both ends on both items (API-WI-22): one PATCH on A.
- **Revision**: always from the fresh read; undo takes the rev from the write's answer, never "rev + 1" (link-only writes may not raise it: API-WI-22 vs API-WI-25; T001 records which).
- **Cycle check**: on the loaded dependency links (all of the plan and the link ends of 032/FR-015); Azure DevOps refuses what the planner cannot see (API-WI-23; longer cycles checked by T001), and the error is shown as such.
- **Existing link of another kind on the drawn pair**: the link card's choice becomes a conversion (remove + add) of that link, not a second link; the Changes line says "Related → dependency".
- **Menus**: `data-vscode-context` on arrows, chevrons, Related lines and tags (`plannerLink: "dependency" | "related"`, `linkFrom`, `linkTo`, `planEditing`), written with `contextMenu.ts`; `webview/context` entries with `when` on `webviewId == 'romeo-azdo.planner' && planEditing`. Direction asked by `window.showQuickPick` in the host (fixed menu titles cannot name ids; OLD decision). A roll-up writes no link keys.
- **Model in place**: after a write the host patches the model's link list and sends `plan` again (no reload); the webview keeps scroll and folds.
- **Undo**: a Changes line carries `link: { from, to, removed?: Kind, added?: Kind }`; undo plans the opposite on a fresh read; a missing or replaced link is a conflict line (032/FR-014).

## Data

```ts
type LinkKind =
  | { kind: "dependency"; first: number; then: number }
  | { kind: "related"; a: number; b: number }
  | { kind: "duplicate"; duplicate: number; of: number };
type KindOffer = { link: LinkKind; late?: boolean; off?: "already" | "cycle" };
type LinkEdit = { patched: number; remove?: LinkKind; add?: LinkKind }; // → JsonPatchOp[] after the fresh read
type LinkMenuTarget = {
  line: "dependency" | "related";
  a: number;
  b: number;
  drawn: [number, number];
};
// ChangeLine gains `link?: { removed?: LinkKind; added?: LinkKind }` for undo.
```

## Messages

- Webview → host: `linkDrop {from, to}` (host answers `linkOffers {from, to, offers: KindOffer[]}`), `linkWrite {link: LinkKind}`, `cancelLink`.
- Host → webview: `plan` (updated links), `writeProgress`/`writeResult` as 032.
- Commands (webview/context, not in the palette): `romeo-azdo.planner.linkToDependency`, `.linkToRelated`, `.linkToDuplicate`, `.linkDelete`.
- Option: `genericLinks` in the kept options (032/FR-001), default off.

## Checks

1. Scrum: drag a link from a Team A PBI (2 weeks) to a Team C PBI (3 weeks) planned earlier: "#A first, then #B" is red; pick "#B first, then #A": blue arrow; Azure DevOps shows the link on both; Undo removes it.
2. Generic links on: a Related line → "Make it a dependency…": the earlier-sprint order is offered first; one revision on one item in its history.
3. A → B → C: drawing C → A is off with "cycle"; A → B again is off with "already linked".
4. A dependency → "Make it a duplicate link…" → "#B is a duplicate of #A": the arrow goes, B shows "Duplicate Of" A; Undo restores the dependency.
5. Delete a link, change it in the web UI, then Undo: a conflict line, nothing written.
6. Basic, Agile, CMMI and the inherited project: add, convert, delete and undo work the same.
