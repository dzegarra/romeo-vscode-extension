# BranchStatus

The area of a watched branch at the top of the sidebar: its state (calm, running, broken, broken by your merge, fixed), the last runs as a chart with the coverage, and a last line that unfolds every run.

## Props

`BranchStatus`: `status` (`BranchStatusModel`, from `core/branches/branchStatus.ts`), `thresholds` (`romeo-azdo.coverage.*`), `open`, `onToggle`, `onOpen(url)`, `repositoryId?` (makes pull request badges right-click targets), `now?` (stories). `BranchAreas`: `areas` (`BranchAreaView[]`, `core/branches/branchArea.ts`), `openKeys` (keys from `branchAreaKey`), `onToggle(key)`, `onOpen(url)`, `now?`. Also exported: `BranchRunList`, `BranchRunRow`, `BranchRunCard`, `RunPerson`.

## Rules

- One layout in every state; the tone changes the frame, the fill and the state word. Broken and "mine" pulse a glow (none with reduced motion) and are an `alert`.
- Broken: what failed and "Broken by [PR] title (avatar)"; the user's own PR is amber and has no avatar.
- Running: the step and the expected end, a progress bar of the usual duration while folded.
- Unfolded: the run going and the one waiting as cards, then the last runs by day, one time scale for all bars, and "All runs in Azure DevOps".
- A branch read with no run (or that does not exist) is calm with only its head and "No runs yet" (muted): no chart, line or toggle; no siren, badge or lane.
- Several watched repositories: the repository's name above its areas; one repository has no header.

## States

Calm, running, broken, broken by me, fixed, unfolded, two areas stacked, two repositories.
