# Feature Specification: Fill field values

**Feature Branch**: `main`

**Created**: 2026-12-04

**Status**: Draft

**Input**: "029": migration spec 029 (specs/README.md), port first. Needs 017 (menus, Change state), 024 (base branch), 025 (alerts, `requiredFields`, Fix a broken team rule…). Owner's answers (2026-12-04): each fill entry has its own types and states (not taken from `requiredFields`); Clear comes back as a P3 story, opt-in per entry; completing a PR (020) does not offer Fill. Later the same day: two more sources, a shell command and a VS Code command (FR-012, FR-013).

## Old files (port source)

Old project `vscode-azdo-workitems`, README "Integrated in Build", rules ALERT-11, ALERT-FIX-2 and ALERT-FIX-7 (the behaviour this spec keeps unless listed below):

- `src/commands/integrationBuild.ts`: `suggestedValue`, `fillIntegrationBuild` (input box with the proposed value and a note), `clearIntegrationBuild` (modal confirmation), `offerIntegrationBuild` (after a state change).
- `src/ci/integrationBuild.ts` (+ test): `lastPublishedVersion`, `integrationBuildValue` (suffix not doubled).
- `src/azdo/azdoBuilds.ts` `getPackageVersions` (name query, exact match on the name).
- `src/rules/alerts.ts` (the "still has a value" alert of a reopened item), `src/rules/alertFixes.ts` (the fill and clear fixes), `src/commands/workItemEdits.ts` (the offer after Change state), `resolveFieldName` (OLD: form name or reference name; now reference name only, FR-001).

Changes: one field and one package hard-coded become a list of entries (FR-001); a second source, a pipeline's build number (FR-003); "reopened" from the state categories, not from state names (FR-008); the value written with a revision test (constitution III; the old write had none). Not brought over: the old setting ids, feed, package, field, type and state defaults (one team's values); the value proposed in Complete (owner, 2026-12-04).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Fill a field from a source (Priority: P1)

A team that records where a fix ships (a release version, a build number) sets one fill entry: the field, its source and a suffix. On a work item of the entry's types in one of its states with the field empty, the right-click menu (017) offers **Fill field value…**, and 025's "is empty" alert for that field offers the same in **Fix a broken team rule…**. The extension looks the value up, shows an input box with the value proposed and a note saying where it came from (or why there is none), and writes what the user confirms.

**Why this priority**: the old project's most used write after Change state; 025 left it out because it was tied to one process's field.

**Independent Test**: on the test org, set an entry for a text field with a pipeline source; on an item of a listed type and state with the field empty, Fill proposes the last successful run's build number plus the suffix; Enter writes it, and the item reads back with it.

**Acceptance Scenarios**:

1. **Given** a package source whose last published version is `0.24.63` and suffix `+`, **Then** the box proposes `0.24.63+`; a version already ending with `+` is not doubled.
2. **Given** the source cannot be read (no permission, no feed, no successful run; a command that fails, prints nothing or takes over 10 s), **Then** the box opens empty with the reason as its note; the user can still type a value.
3. **Given** the item changed since it was read, **Then** nothing is written and the user is told to try again (revision test).
4. **Given** the user presses Escape or confirms an empty box, **Then** nothing is written.
5. **Given** a command source in an untrusted workspace, **Then** nothing runs and the box opens empty with "Runs only in a trusted workspace" as its note.

---

### User Story 2 - Fill offered on a state change (Priority: P2)

When the user moves an item with the extension (Change state from the menus, 017; the Details panel's state, 012) into one of an entry's states, and the entry's field is empty, the same input box opens right after the move. The move is already done; the box only adds the field.

**Why this priority**: the moment the field becomes required is the moment the user knows its value; without it, the alert comes one refresh later.

**Independent Test**: Change state of an item of a listed type to a listed state: the box opens with the proposed value; Escape leaves the item moved with the field empty.

**Acceptance Scenarios**:

1. **Given** the field already has a value, **Then** no box.
2. **Given** a state change made in the browser, **Then** no box (only the extension's own moves offer it).

---

### User Story 3 - Clear a value left on a reopened item (Priority: P3)

With `clearWhenReopened` on in an entry, an item of its types whose field has a value while its state comes before every state of the entry in its type's state order (it went back: the build in the field did not fix it) gets the alert "Is <state> but "<field>" is still <value> (reopened? a new value is proposed when it is <states> again)". **Fix a broken team rule…** offers **Clear <field>**: a confirmation that says the value it removes, then the field is emptied. Moving such an item back with Change state offers the same Clear right after the move.

**Why this priority**: keeps a wrong release number from reaching the testers; rarer than filling.

**Independent Test**: on the test org, with an entry whose states are in the Resolved category, move a filled item back to an InProgress state: the alert shows, Clear asks, then empties the field, and the alert goes on the next refresh.

**Acceptance Scenarios**:

1. **Given** the item moved forward to a later category (Completed), **Then** no alert.
2. **Given** a state of the same category as the entry's states but not listed, **Then** no alert (silent, constitution II).

### Edge Cases

- A field the item's type does not have, or a type or state name the process does not list: the entry is ignored for that item, nothing offered.
- A field that is read-only, an identity, a date, a number or a picklist that refuses the value: Azure DevOps refuses the write; its message is shown as is (API-WI-17).
- A package name that matches several packages of the feed (name query): only the exact name (case ignored) counts.
- Deleted versions are skipped; the newest by publish date wins, else the one marked latest.
- Two entries for the same field on the same item: the first one in the list.
- The source cannot be read while the organization is throttled (006): as scenario 1.2.

## Requirements _(mandatory)_

### Settings

- **FR-001**: `romeo-azdo.fill.fields` is a list of `{ referenceName, types, states, source, suffix?, clearWhenReopened? }` (empty is off, the default; resource scope, so a team commits it in `.vscode/settings.json` as 025/FR-001). `referenceName` is the field's reference name, never its name or form label (2026-12-05: a form label that differs from the field's name made an entry silently do nothing, so the key was renamed from `field`; an entry still using `field` is ignored and logged once); an entry whose field is not on a type it names is logged once; `types` and `states` are names, left empty they match any; `suffix` (default empty) is appended unless the value already ends with it; `clearWhenReopened` defaults to off. An entry with no field or no valid source is ignored and logged once.
- **FR-002**: No type, state, field, feed, package or pipeline name in the code or in the defaults (constitution I). The texts use the item's own type and state names and the field's label (as the Glossary's Label column: form label, else field name, else reference name; 2026-12-05), never the reference name settings use.

### Sources

- **FR-003**: `source` is one of:
  - `{ "package": { "feed", "name", "protocol"? } }`: the version of the package's last published version in an Azure Artifacts feed of the project or of the organization (deleted versions skipped; newest publish date, else the latest flag); `protocol` (e.g. `upack`, `npm`) narrows the search, empty is any.
  - `{ "pipeline": <name or id>, "branch"? }`: the build number of the pipeline's latest completed, succeeded run on `branch`; empty `branch` is 024's base branch of the pipeline's repository (`ci.baseBranch` when that repository is open, else its default branch).
  - `{ "command": "<command line>", "cwd"? }`: the first line of the command's output, trimmed (FR-012).
  - `{ "vscodeCommand": "<command id>", "args"? }`: the text another extension's command returns; a number is turned into text, anything else is no value (FR-012).
- **FR-004**: The proposed value and the note come from a pure module (constitution VI), with the old tests ported: version choice, suffix, note texts.

### Command sources

- **FR-012**: The `command` source runs in the item's workspace folder (the first folder when unknown), or in `cwd` relative to it, on the machine where the extension runs (the remote side of a remote workspace), with a 10 s limit; a non-zero exit, a timeout or no output is no value, and the note gives the first line of its error output or "timed out". `{id}`, `{type}`, `{state}` and `{referenceName}` in the command line and in `args` are replaced by the item's values (shell-quoted in the command line). The `vscodeCommand` source calls the command with `args`; a command that is not registered or throws is no value, the note says which.
- **FR-013**: Both run only when the user chooses Fill or when the state-change box opens (US2), never in the background or on a refresh. They run only in a trusted workspace (Workspace Trust; `fill.fields` is a restricted setting, so an untrusted workspace's value is not read). The note always names what ran ("From `./scripts/next-version.sh`"), and the box asks before anything is written (FR-005). No request to Azure DevOps.

### Writes

- **FR-005**: Every write asks first: Fill through the input box (FR-006), Clear through a modal confirmation that shows the value it removes. One write per confirmation, with a revision test (API-WI-16, API-WI-21 for the removal); a refused write leaves the item as it was and shows the reason.
- **FR-006**: The input box: title `"<field>" of #<id>`, the proposed value selected, the note as its prompt, an empty value refused. After the write, a status bar message for 5 s and a refresh of the item (006).

### Where it is offered

- **FR-007**: Fill shows in the work item right-click menu (017's menu model: sidebar, Details panel, timeline) as **Fill field value…** (a menu title cannot carry the field name; with several entries, a quick pick of "Fill <field>") for an item of an entry's types and states with the field empty, and in Fix a broken team rule… (025 US3) next to a `requiredFields` "is empty" alert of the same field. After a state move by the extension into an entry's states with the field empty, the box opens by itself (US2). Completing a PR offers nothing (owner, 2026-12-04).
- **FR-008**: "Reopened" (US3) is a state that comes before the earliest of the entry's states in the type's state order: by category (002) first, in the order Proposed, InProgress, Resolved, Completed, then by the process order of the states inside a category (so Committed → Ready-to-test → Committed, all InProgress, is reopened); Removed and unknown states never count. The Clear alert is a 025 alert (card lines, banner, badge, status bar count, Before completion) and only exists while an entry with `clearWhenReopened` is on.

### Request cost

- **FR-009**: Off (no entry): no request. Fill: one read of the source per box (package versions; or the pipeline's runs filtered by branch and result, `$top=1`) plus, once, one read of the pipeline (its id when named by name, its repository when `branch` is empty), kept as metadata (006); then one write. Whether the item's type has the field: one read of the type's fields per type an entry names (or per type shown when `types` is empty), once, kept as metadata (006). The Clear alert reads the entries' fields with the sidebar's items, as `requiredFields` does (025/FR-008): no extra request. The state-change offer uses the item the move returned (API-WI-16).
- **FR-010**: Verified on the test organization before the code (constitution V), into docs/azure-devops-api.md: the package versions of a feed (project and organization feeds; `isDeleted`, `publishDate`, latest flag; the name query matching by substring), the answer without the Packaging permission, the latest succeeded run of one pipeline on one branch with its `buildNumber`, and writing a text field with a revision test. The test org gets a feed with a package and a few versions (seeding).

### UI

- **FR-011**: No new view: the menu entries are 017's, the box and the confirmation are native, the Clear alert uses 025's alert line (WorkItemCard story with this alert, both themes, 300 px). No canvas round.

### Documentation

- **FR-014**: The setting and each of its properties have a description with an example and a link to the guide page `docs/guide/fill-field-values.md` (its section for that property or source); the JSON editor offers a ready entry per source. The guide page has a complete example per source, the placeholders with a script, Clear, trust and permissions, and a troubleshooting list (owner, 2026-12-04: hard for new users).

### Key Entities

- **Fill entry**: reference name, types, states, source, suffix, clear when reopened.
- **Source**: a package of a feed, a pipeline and branch, a shell command or a VS Code command; gives a value or a reason for none.

## Success Criteria _(mandatory)_

- **SC-001**: With no fill entry, the request log shows no request this spec adds.
- **SC-002**: On the four test projects, an entry on a text field of a requirement- or bug-level type fills it from each source (a script of the repository for `command`) in one confirmation, and the Clear alert fires and clears on a reopened item.
- **SC-003**: No write ever happens without a confirmation, and a change made by someone else meanwhile is never overwritten.
- **SC-004**: The old tests pass, ported to the generic entries.

## Assumptions

- Signing in with a PAT needs the Packaging (Read) scope for a package source; without it the box opens empty with the reason (scenario 1.2), never an error dialog.
- Only text-like fields are meant; other field types are not refused up front, Azure DevOps decides (edge case).
