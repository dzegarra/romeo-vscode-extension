# Research: Work item details panel

R1–R4 were checked on the test organization on 2026-11-16; their facts go to docs/azure-devops-api.md (plan step 1).

## R1. State move: revision test and refusals

- **Decision**: one `PATCH` with `test /rev` then `replace /fields/System.State` (API-WI-16). The answer is the whole item: the store takes it as the new copy (no read after the write, so a move costs **1** request, not the spec's 1 + 1). 412 → `conflict` (the panel offers Reload); 400 `RuleValidationException` → the first `RuleValidationErrors[].errorMessage`, else the message (API-WI-17). The panel never adds fields to the patch (FR-020: read-only), so a required-field refusal is shown, not fixed.
- **Rationale**: verified on the four projects; backward and skipping moves are accepted, so every state of the bar is clickable.
- **Alternatives**: read the item before writing (a request for what the revision test already guards).

## R2. Add task

- **Decision**: one `POST …/workitems/${type}` with title, assignee (the user's `uniqueName`, 001/FR-012), the parent's iteration and area, and the `Hierarchy-Reverse` link (API-WI-18). The answer is the new task; the store adds it to the parent's children itself, because the parent's `rev` does not change and a "changed since" cycle would not see it (API-WI-5, API-WI-18). Types: `taskBacklog.workItemTypes` of the team's backlog model (002); several → a QuickPick.
- **Rationale**: one request; the panel and the sidebar show the task at once.

## R3. Required fields "in the way" (FR-012 a)

- **Decision**: an empty field counts when (1) the type's fields say `alwaysRequired`, or (2) a process rule `makeRequired` targets it under a condition `when System.State = S` with S a state of the Completed category, and no copy rule (`copyValue`, `copyFromCurrentUser`, `copyFromServerClock`) fills it under the same conditions (API-PROCX-20). Rules are read once per type and process, cached with the process model (24 h, 002/FR-011): 1 request per type the first time. The process id is the project's `processTemplate.templateTypeId` (API-ORG-2). Rules that cannot be read (permission, not verified) → only (1), silently.
- **Rationale**: `alwaysRequired` alone misses every "required when Done" rule, which is exactly what keeps an item from being completed; filtering copy rules drops the system's auto-filled fields (ClosedDate, ClosedBy).
- **Spec change**: FR-012 (a) said "required for the item's current state"; it now says "required to reach a Completed state", which is what Before completion means. Corrected in spec.md in this change (constitution VIII).
- **Alternatives**: `alwaysRequired` only (misses the main case); try the write and read the refusal (a write to learn a rule, against constitution III).

## R4. Activity source

- **Decision**: item updates (API-WI-19) give state changes with who and when, and the PR and commit links added; PR events come from the PR answers (R10). The latest update's `revisedDate` (`9999-…`) is ignored; the date of an event is the update's `System.ChangedDate`.
- **Rationale**: one request gives the item's own history; nothing else needed for states.

## R5. One store for the panel, looking up the sidebar's first

- **Decision**: `DetailsStore` keeps items by id with their revision. Opening an item first takes what `MyWorkStore` already holds (the listed card and its linked items, with relations); it reads only the ids it lacks, in one batch (API-WI-1 with `$expand: relations`, `errorPolicy: "omit"`, API-WI-2). A refresh cycle reads, in one batch, the ids of every visible panel and their linked items whose sidebar copy did not change in that cycle.
- **Rationale**: a listed item costs 0 or 1 request (spec cost), and the two stores never disagree about a listed item's revision.
- **Alternatives**: extend `MyWorkStore` to hold any item (mixes the sidebar's query results with items it does not list, and its "changed since" cycle with ad-hoc reads); always read the item (1 request per open, against constitution IV).

## R6. Rich text under the strict CSP

- **Decision**: a pure allow-list sanitizer in `core/details/richText.ts`: keeps text, `p`, `div`, `br`, `b`, `strong`, `i`, `em`, `u`, `s`, `code`, `pre`, `ul`, `ol`, `li`, `h1`–`h6`, `blockquote`, `table`, `thead`, `tbody`, `tr`, `th`, `td`, `a[href]` (http, https, mailto only); drops every other element (with its content for `script`, `style`, `iframe`, `object`), every `style`, `class`, `id` and `on*` attribute. `img[src]` is kept, its `src` replaced (see the images point below). Links open through the host (`openLink`, http/https only). The page renders the sanitized HTML into a container; the CSP still blocks any script that slipped through.
- **Images** (as the old project did, its `embedImages` and `getImageAsDataUri`): the host collects the `img` sources of the sanitized fields; those on the organization's host (attachments, which need the user's token) are downloaded **in the host** through the gateway (feature `details`), checked to be an image (`Content-Type: image/*`) and at most 10 MB, and replaced by `data:` URIs, which the CSP allows. The token never reaches the page and is never sent to another host (constitution VII). An image of another host, or one that fails, becomes a link to its URL (our CSP, unlike the old project's `img-src https:`, loads no remote image). Attachment URLs name a file that never changes, so the data URI is kept in the disk cache (006/FR-005) by URL: each image costs **1** request, once. The images are downloaded after the panel is first drawn; the page shows a placeholder of the image's size meanwhile.
- **Rationale**: no new dependency (DOMPurify needs a DOM in the host; in the page it would add weight and still need our allow-list); the CSP test of the page keeps passing because no `style` attribute survives.
- **Alternatives**: images as links (what an earlier draft of this plan did; loses screenshots, which descriptions and bugs rely on, and the old project showed them); `img-src https:` in the CSP (would load trackers and still not authenticate attachments); DOMPurify in the page (a dependency for what 40 lines of allow-list do on a parsed tree); plain text only (loses lists and tables, which descriptions use).
- **Note**: the host parses with a tiny tokenizer, not a regex on the whole document; tests include nested lists, entities, unclosed tags and `javascript:` links.

## R7. The panel's actions reuse 007 and 008's flows

- **Decision**: Create branch calls `createBranch(deps, id)` (007, takes an item id). Checkout calls `checkOutBranch` with the item's branch. Create pull request runs 008's `createPullRequest`, which works from the checked-out branch: so it is the primary action only when the item's branch is checked out in this window; otherwise **Checkout** is the next step. Publish and Open PR take the PR key (`publishPullRequest(deps, key)`, the PR's web page). Delete branch runs 007's delete with its checks, narrowed to the one branch (a new optional parameter of `deleteBranches`).
- **Rationale**: one flow per action, already tested; the panel only chooses which one is next.
- **Alternatives**: a panel-specific create-PR without checkout (would duplicate 008's policy and duplicate-PR checks).

## R8. Next step rule

- **Decision** (`core/details/actions.ts`), for a listed item: no linked branch → Create branch; a branch not checked out and no PR → Checkout; checked out and no PR → Create pull request; a draft PR → Publish; a published PR → Open PR #N (the others go to ⋯). With several PRs, 010's followed PR (`followedPullRequest`). The rule reads 010's `TrackModel` stations so the track and the buttons never disagree.
- **Alternatives**: a separate rule from raw facts (two rules that can drift).

## R9. Reused panel, pinned tabs, visibility

- **Decision**: `views/detailsPanels.ts` creates the reused `WebviewPanel` (`ViewColumn.Active`, `retainContextWhenHidden: false`; the page saves its scroll and folds with `vscode.setState`). Pin creates a new panel for the current id and the reused one goes back in its history (or closes when its history is empty). Visible ids are tracked with `onDidChangeViewState`; the store reads only for those (006/FR-006). Panels are not serialized (no `registerWebviewPanelSerializer`), so nothing is restored or read at start-up (spec edge case).
- **Alternatives**: `retainContextWhenHidden` (memory for every hidden tab, and the page would keep stale data); a custom editor (needs a document URI per item, and VS Code's own tab reuse rules would fight the Back history).

## R10. Activity

- **Decision**: on `activityVisible`, read the item's updates (API-WI-6, one request, paged by `$top`/`$skip` when over 200), then for each PR linked to the item (from its relations, API-DEV-1) the PR itself (API-PR-9), its iterations (pushes, API-PR-5), threads (votes, API-PR-4: `VoteUpdate` system threads) and PR builds (API-BLD-2): 4 per PR. Updates and the answers of completed PRs go to the disk cache (they never change); an active PR's answers are kept in memory until the next cycle. Events: state changes (from updates' `System.State`), PR created and completed (PR answers), pushes, votes, CI runs (result and duration). Kinds (the chips): states (state changes), PRs (created, completed, pushes), reviews (votes), CI (runs). Newest first, five then Show all. Year marks when the events span more than one calendar year.
- **Alternatives**: read the activity on open (pays for a section most opens never scroll to); WIQL `ASOF` per day (many requests).
