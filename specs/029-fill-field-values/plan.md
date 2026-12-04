# Implementation Plan: Fill field values

**Branch**: `main` | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

## Summary

Port OLD's Integrated in Build Fill and Clear (OLD = `vscode-azdo-workitems`) as generic fill entries (FR-001): four sources (package, pipeline, shell command, VS Code command), Fill in the right-click menu, in 025's Fix a broken team rule… and after a state move, Clear as a 025 alert with its fix. The decisions (which entry applies, the proposed value and its note, reopened, placeholders and quoting) sit in a new pure `src/core/fill/` with OLD's tests; the sources are thin readers and runners. The owner asked (2026-12-04) for documentation a new user can follow: every setting description has an example and a link to a new guide page, which has a worked example per source (Documentation below).

## Technical Context

Only what this feature adds to docs/architecture.md:

- **Dependencies**: none new. The shell command runs with Node's `child_process.execFile` of the platform shell (`/bin/sh -c`, `cmd.exe /d /s /c` on Windows), as the `execFile` helper of `src/vscode/branchUi.ts` does for git.
- **Storage**: memory only: the fields of each type named by an entry (012's `typeFields`, metadata freshness of 006), pipeline id by name and its repository, and which path a feed answered on (project or organization). Nothing on disk: a latest version or run changes.
- **Performance Goals** (FR-009, SC-001): no entry → 0 requests. With entries: 1 `typeFields` read per type that an entry names (or per type shown when `types` is empty), once, as metadata, so the menu entry knows the type has the field (edge case 1). Per Fill: 1 source read (package or pipeline; command sources none) + 1 write; the first pipeline use adds 1 definition read. Clear alert: 0 (the sidebar reads items with all their fields).
- **Scale**: a few entries; one Fill at a time.

## Constitution Check

- I: no field, type, state, feed, package, pipeline or command in code or defaults (FR-002); `fill.fields` is empty by default; reopened uses the type's state order: category, then process order (FR-008).
- II: a type whose fields are unread, an unknown name, an unread source: nothing offered, or an empty box with the reason (scenario 1.2); Clear says nothing on a same-category state.
- III: Fill and Clear ask first; one write with `test /rev` (`updateField`, as `updateState`); the commands never run in the background (FR-013).
- IV: costs above; metadata cached; no polling.
- V: FR-010: T1 verifies on the test org and records API-PKG-1..3, API-BLD-13 and API-WI-24 (next free ids) before any code (feed versions on the `feeds.dev.azure.com` host, project vs organization feed, the answer without Packaging, the latest succeeded run of one pipeline on one branch with `buildNumber`, a text field written and removed with `test /rev`). Seeding: a project feed and an organization feed with a Universal package of three versions, one deleted.
- VI: `src/core/fill/` pure, OLD `integrationBuild.test.ts` ported, plus tests for entry matching, reopened on the four processes' categories, placeholders and quoting (POSIX and Windows).
- VII: commands get the item's id, type, state and field name only; no token, no environment added.
- IX UI: no new UI; the Clear alert is 025's alert line (FR-011).

**Gate**: passes.

## Project Structure

```text
src/core/fill/                     # new, pure, each with *.test.ts
  settings.ts      # read + validate romeo-azdo.fill.fields (bad entry → ignored, logged once)
  entries.ts       # entry for an item (types, states, field empty, type has field); first wins
  value.ts         # OLD lastPublishedVersion + integrationBuildValue (suffix); note texts per source and failure
  reopened.ts      # FR-008: state order (category, then process order), reopened test
  placeholders.ts  # {id} {type} {state} {referenceName}; shell quoting per platform; args substitution
  afterMove.ts     # after a move: fill, clear or nothing
src/core/rules/alerts.ts, alertInput.ts, alertFixes.ts # + rule "fillReopened"; fixes "fill" (next to requiredFields of the same field) and "clear"
src/core/menu/catalog.ts           # + "Fill field value…" (flag hasFill), 5_edit
src/core/cards/models.ts, workItemCard.ts # + fillFields: names of the entries that apply (flag source)
src/azdo/endpoints/packages.ts     # new: package versions (feeds host, gateway baseUrl as tests.ts does for vstmr)
src/azdo/endpoints/builds.ts       # + latestSucceededRun(definition, branch), definition (id by name, repository)
src/azdo/endpoints/wit.ts          # + updateField(id, rev, ref, value | undefined)
src/vscode/fillSources.ts          # new: runs the four sources (trust check, 10 s, execFile / executeCommand)
src/commands/fill.ts               # new: Fill (quick pick when several entries), Clear, offer after a move
src/commands/menu.ts, rules.ts     # handler "fill"; the new fixes
src/extension.ts                   # wiring; both writeState paths (menu, Details) call afterMove
package.json                       # setting with schema, examples, snippets; command; restrictedConfigurations
docs/guide/fill-field-values.md    # new guide page
docs/guide/settings.md, team-rules.md, README.md, privacy.md, troubleshooting.md
```

**Structure Decision**: `core/fill` is its own folder, not part of `core/rules`: Fill writes and runs sources, rules only flag; only the reopened alert joins the rules, through one input.

**UI**: no new UI. The Clear alert reuses 025's WorkItemCard alert line (port, one story with it); the menu entry, quick pick, input box and modal are native.

## Decisions

- **Menu entry** (FR-007): VS Code menu titles are static, so the right-click entry is "Fill field value…"; with one entry for the item it opens the box at once, with several a quick pick of "Fill <field>". Fix a broken team rule… labels are dynamic: "Fill <field>", "Clear <field>". Spec FR-007 is corrected in this change (constitution VIII).
- **Type has the field**: from `typeFields` of the item's type (cached); unread → entry not offered (II). Fields in settings are reference names, matched without regard to case against the type's fields (`resolveReferenceName`); an entry whose field the type lacks is logged once.
- **Package** (FR-003): `GET https://feeds.dev.azure.com/{org}/{project}/_apis/packaging/feeds/{feed}/packages?packageNameQuery=&includeAllVersions=true[&protocolType=]` (OLD call); 404 → once on the organization path without `{project}`, and the path that answered is remembered. Exact name, case ignored. Deleted versions are left out without `includeDeleted` (API-PKG-1). Without credentials the feeds host answers 302 to sign-in (API-PKG-3): treat it as "no access".
- **Pipeline**: `pipeline` as a number is the definition id, else the name (definitions by name, one read); branch = `branch`, else 024's base branch for the definition's repository (`ci.baseBranch` of the open folder with that repository, else the repository's default branch from the definition). Value = `buildNumber`. Definitions by name need `includeAllProperties=true` for `repository`; `branchName` takes the full ref `refs/heads/…` (API-BLD-13).
- **Shell command**: `execFile(shell, [flag, line], { cwd, timeout: 10_000, maxBuffer: 64 KB, windowsHide: true })`; placeholders quoted for that shell (POSIX `'…'` with `'\''`; Windows `"…"` with `""`); value = first non-empty stdout line. `cwd` relative to the item's folder (multi-root: the folder whose repository the item's branch is in, else the first).
- **VS Code command**: `getCommands(true)` must list it; `romeo-azdo.*` commands refused (no loops); the result is a string or number.
- **Trust** (FR-013): `fill.fields` joins `restrictedConfigurations`, and both command sources also check `workspace.isTrusted` (a user-level entry in an untrusted window still does not run).
- **After a move**: `afterMove(entries, before, after, process)` on the item the PATCH returned (API-WI-16): into an entry's states with the field empty → Fill; into a reopened state with a value and `clearWhenReopened` → Clear. Both writeState paths call it after `ok`.
- **Write**: `updateField` sends `test /rev` + `replace` (Fill) or `remove` (Clear, as API-WI-21); 412 → "changed meanwhile, try again" (scenario 1.3); 400 → Azure DevOps' message (API-WI-17).

## Data

```ts
// src/core/fill/settings.ts — parsed form; the setting's JSON is keyed as spec FR-003 ({ "package": {…} }, { "pipeline", "branch"? }…)
type FillSource =
  | { kind: "package"; feed: string; name: string; protocol?: string }
  | { kind: "pipeline"; pipeline: string | number; branch?: string }
  | { kind: "command"; command: string; cwd?: string }
  | { kind: "vscodeCommand"; id: string; args?: unknown[] };
interface FillEntry {
  field: string;
  types: string[];
  states: string[];
  source: FillSource;
  suffix: string;
  clearWhenReopened: boolean;
}
type SourceResult = { value: string; note: string } | { value?: undefined; note: string };
```

## Messages

- Setting `romeo-azdo.fill.fields` (array, resource scope, restricted): JSON schema with `oneOf` per source, `markdownDescription` on the setting and on every property, `defaultSnippets` (one per source).
- Command `romeo-azdo.fillField` (menu "Fill field value…", hidden from the palette).
- Webview card context gains `hasFill` (menu flag) only.

## Documentation

Owner's request (2026-12-04): a new user must manage without reading the code.

- **Setting descriptions** (package.json): the setting's `markdownDescription` says what it does in one sentence, shows a full two-entry example (a pipeline entry and a command entry), and ends with "See [Fill field values](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/fill-field-values.md)". Each property's description (`field`, `types`, `states`, `suffix`, `clearWhenReopened`, and each source's keys) has a one-line example and links to its section of the page (`#package`, `#pipeline`, `#command`, `#vs-code-command`, `#clear-a-reopened-item`). `defaultSnippets` insert a filled-in entry per source ("Fill from a pipeline's build number"…), so the JSON editor offers them.
- **Guide page** `docs/guide/fill-field-values.md`: what Fill does and where it shows (menu, fix, after a move); a starter that pairs with `rules.requiredFields`; one section per source, each with a complete `.vscode/settings.json` example, what value it proposes and what the note says when it fails; placeholders with a script example (POSIX and PowerShell); Clear when reopened, with the state-order rule in plain words; trust and safety (trusted workspace only, never in the background, the note names what ran); permissions (PAT needs Packaging (Read) for a package source); a troubleshooting table (no menu entry, empty box, timeout, command not found).
- **Other pages**: settings.md (a "Fill field values" section and table row), team-rules.md (the Fill and Clear fixes, link), README.md of the guide (index line), privacy.md (commands run locally with the item's id, type, state and field), troubleshooting.md (link).
- **Check**: `scripts/check-settings-doc.mjs` (already in `npm run check`) also checks that every guide link in a setting description points to an existing page and heading anchor, so a renamed heading fails the check.

## Checks

1. With no entry: the request log shows nothing new (SC-001).
2. Pipeline entry on a text field of a bug-level type in each of the four projects: Fill proposes the last succeeded build number + suffix, writes it (SC-002).
3. Package entry on the seeded feed: the newest non-deleted version is proposed; with a PAT without Packaging the box opens empty with the reason.
4. Command entry with a repository script using `{id}`: proposes its output; in an untrusted window it does not run (scenario 1.5).
5. Change state into a listed state: the box opens; Escape leaves the item moved (US2).
6. `clearWhenReopened`: move a filled item back: alert, Clear asks, empties; edited meanwhile in the browser: nothing written.
