# Quickstart: checking 013

Required checks (spec clarifications): `npm test` (unit and stories) and the Storybook fidelity check. The manual steps below are guides, run on the test organization with `playground` cloned in the workspace (F5, signed in).

1. **Unit**: `npm test` — the new pure rules pass: header overflow order, `inWorkspace`, row badge or button (never both, SC-003), task icons from relations.
2. **Header (story 1)**: open a listed item → See in Azure DevOps, the highlighted button, Checkout and ⋯ in the header; no action bar in the body. Narrow the panel → only See in Azure DevOps and the highlighted one stay, the rest in ⋯.
3. **New branch (story 2)**: on an item with a branch, Branches → New branch → a second branch is linked; both listed.
4. **Workspace sign (story 3)**: in the picker, `playground` first and preselected; every other repository marked "not in this workspace". Create one there → no Check out offered.
5. **Row PR (story 4)**: a row without PR → Create PR, from a branch not checked out → PR created on the server, the row shows its badge. A row with a draft → Draft badge, no button.
6. **Task icons (story 5)**: tasks with a branch, a PR, both, none → the right icons and tooltips. The request log shows no extra request when the panel opens (SC-005).
7. **Fidelity**: `npm run storybook`, the changed stories (DetailsHeader, BranchList, TaskRow, Screens) in dark and light; run the `ui-check` agent against the approved canvas boards; then the owner's check.
