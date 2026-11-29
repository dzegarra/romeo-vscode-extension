# Tasks: Connection and sign-in

**Input**: [spec.md](spec.md), [plan.md](plan.md), [../../docs/architecture.md](../../docs/architecture.md)

Format: `- [ ] ID [P] [Story] Description`. `[P]` = can run in parallel with the other `[P]` tasks of its phase (different files). Tests are written first and must fail before the code that makes them pass (constitution VI). This file also holds the **project setup** shared by every feature (Phase 1).

## Phase 1: Project setup (shared by all features)

- [x] T001 Create `package.json` (name, publisher placeholder, `engines.vscode` `^1.95.0`, `main: dist/extension.js`, activation on the view and commands, scripts `build` (`vite build`), `watch` (`vite build --watch`), `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `lint` (`oxlint --type-aware`), `format` (`oxfmt`), `format:check` (`oxfmt --check`), `package`, `check` = typecheck + test + lint + format:check + build), `.vscodeignore`, `.nvmrc` (22); dev dependencies `typescript ^7.0.2`, `vite ^8.3`, `vitest ^5.1`, `oxlint ^1.93`, `oxlint-tsgolint ^7.0`, `oxfmt` (exact version, it is before 1.0), `@types/vscode ~1.95.0`, `@types/node ^20`
- [x] T002 [P] `tsconfig.json` (`strict`, `module` `preserve`, `moduleResolution` `bundler`, `target` ES2022, `noEmit`; `src/` and `test/`)
- [x] T003 [P] `vite.config.mts` build: SSR/library build of `src/extension.ts` → `dist/extension.js`, format `cjs`, `ssr.noExternal: true`, external `vscode` and `/^node:/`, target `node20`, sourcemaps; check the bundle exports `activate` and contains no `import.meta`
- [x] T004 [P] Vitest config as the `test` block of `vite.config.mts` (node environment, `test/**` and `src/**/*.test.ts`)
- [x] T005 [P] Lint and format with the tools' recommended defaults: `.oxlintrc.json` as `oxlint --init` writes it (plugins `typescript`, `unicorn`, `oxc`; category `correctness` as errors, which with `--type-aware` includes `no-floating-promises`, `await-thenable`, `restrict-template-expressions`, `unbound-method`), plus one project rule: an override for `src/core/**` with `no-restricted-imports` of `vscode` and `src/azdo/**` (constitution VI). `.oxfmtrc.json` as `oxfmt --init` writes it (no style options). Check that a deliberate floating promise and a `vscode` import in core both fail lint. `.vscode/extensions.json` recommends `oxc.oxc-vscode`; `.vscode/settings.json` sets it as default formatter with format on save
- [x] T006 [P] `.vscode/launch.json` (Run Extension, Extension Tests) and `.vscode/tasks.json` (build)
- [ ] T007 [P] CI for the repository: `azure-pipelines.yml` running `npm ci && npm run check` on pull requests [NEEDS CLARIFICATION: Azure Pipelines in the test organization, or GitHub Actions if the repository moves to GitHub for open source?]
- [x] T008 Folder skeleton of [architecture.md](../../docs/architecture.md#modules) with an `index.ts` per folder; `src/extension.ts` that activates and registers nothing yet
- [x] T009 README for contributors: build, test, run (F5), where the specs and docs are; replace the placeholder `README.md`
- [x] T010 Fixture recorder `scripts/record-fixtures.mjs`: reads `AZURE_DEVOPS_EXT_PAT` from `.env`, calls the read endpoints listed in each plan for the seven test projects, replaces identities, e-mails and display names with placeholders (`user-1`, `user-1@example.test`), writes `test/fixtures/<project-slug>/<endpoint>.json`; never prints the token
- [x] T011 Test helper `test/fixtures/index.ts` (load a fixture by project and endpoint, typed) and a test that fails if any fixture contains an e-mail address or the organization owner's name

**Checkpoint**: `npm run check` passes on an empty extension; fixtures recorded.

## Phase 2: Foundations of this feature

- [x] T012 [P] Test `src/core/connection/remoteUrl.test.ts`: every form of API-ORG-3 (HTTPS dev.azure.com with and without user, visualstudio.com with and without `DefaultCollection`, SSH dev.azure.com, SSH vs-ssh.visualstudio.com), encoded names, non-Azure remotes → `undefined` [FR-001]
- [x] T013 [P] Test `src/core/connection/resolve.test.ts`: settings > remote > none; `origin` first, then the first Azure DevOps remote [FR-002]
- [x] T014 Implement `src/core/connection/remoteUrl.ts` and `resolve.ts` (T012, T013 pass) [FR-001, FR-002]
- [x] T015 Test `src/azdo/gateway.test.ts` (stubbed `fetch`): auth header added, 401 → one retry with a fresh token then `SignInRequired`, 403 with `AadUserStateException` → `IdentityNotAccepted`, 404 `TF200016` → `ProjectNotFound`, network error → `Offline`; no token in any error text [FR-014]
- [x] T016 Implement `src/azdo/gateway.ts` (minimal: auth, error classification; limits and records come in 006)

## Phase 3: User Story 1, connect from an Azure Repos clone (P1)

**Independent test**: open a clone of the test organization; the view title shows organization and project with no setting.

- [x] T017 [US1] `src/vscode/gitRemotes.ts`: get the git extension API, wait for initialized repositories with remotes (30 s), return the remotes of the first folder (FR-003)
- [x] T018 [US1] Settings `romeo-azdo.organization`, `romeo-azdo.project` in `package.json` (workspace scope) and reader `src/vscode/settings.ts` [FR-002]
- [x] T019 [US1] `src/store/connectionStore.ts`: resolve the connection at start and on remote/setting change; emits `connectionChanged` [FR-006]
- [x] T020 [US1] Connection state `loading` while T017 waits; every webview shows it as the `ViewState` loading skeleton (drawn by 004 T013)

## Phase 4: User Story 3, sign in once, never interrupted (P1)

**Independent test**: sign out in VS Code; no dialog appears until **Sign in** is clicked.

- [x] T021 [P] [US3] Test `src/azdo/auth.test.ts` (stubbed `vscode.authentication`): silent session per request, token reused until 5 min before expiry, remembered account asked by name, `createIfNone` only from the command [FR-010]
- [x] T022 [US3] Implement `src/azdo/auth.ts` (Microsoft provider, scope `499b84ac-1321-427f-aa17-267ca6975798/.default`, account in `globalState`) [FR-007, FR-009, FR-010]
- [x] T023 [US3] Commands `romeo-azdo.signIn`, `romeo-azdo.signOut`; connection state `signIn`, shown by the webviews as the `ViewState` signIn with its Sign in button (FR-008)
- [x] T024 [US3] Read `connectionData` once per session → `Me` in `connectionStore` (FR-012)

## Phase 5: User Story 2, connect without an Azure Repos clone (P1)

- [x] T025 [US2] Connection state `noProject`, shown as the `ViewState` noProject with **Choose project…** and **Open settings** (FR-004)
- [x] T026 [US2] Command `romeo-azdo.chooseProject`: ask the organization (prefilled from settings), list projects (`GET _apis/projects`), save to workspace settings (FR-005)

## Phase 6: User Story 4, understand why it cannot connect (P2)

- [x] T027 [US4] One connection state per error class of T015, each with its `ViewState` texts and actions in the design system (FR-013); "identity not accepted" opens the organization URL in the browser (`romeo-azdo.openOrganization`)
- [x] T028 [US4] Offline: keep the last model, mark it stale, retry on the next cycle (with 006)

## Phase 7: User Story 5, personal access token (P3)

- [x] T029 [US5] Commands `romeo-azdo.usePat` (input box, password mode, stored in `context.secrets` as `romeo-azdo.pat:<org>`) and `romeo-azdo.removePat`; `auth.ts` uses the PAT while set [FR-011]
- [x] T030 [US5] Connection state `patRefused`, shown as the `ViewState` patRefused with replace / remove actions

## Phase 8: Polish

- [x] T033 [US2] Auth hardening (FR-008, FR-009, FR-010): one silent lookup shared by parallel requests; a signed-out window asks VS Code at most once a minute (lifted when the sessions change); several Sign in clicks share one dialog; no account chosen yet = signed out, VS Code not asked (API-ORG-8). Tests in `src/azdo/auth.test.ts`
- [ ] T031 F5 check against the test organization: Microsoft sign-in with the organization owner's account (spec Assumptions; API-ORG-4); record the result in docs/azure-devops-api.md
- [ ] T032 Update docs/phase-one-validation.md with SC-001..SC-003 results

## Dependencies

Phase 1 → everything. T014 → T019. T016 → T022 → T024. Phases 3–5 can be done in any order after Phase 2; Phase 6 needs 3–5.

Not built in phase one: FR-015 (Azure DevOps Server) is out of scope.

The view states are webview states: the store gives the state, the `ViewState` component of the design system draws it (004 T013). The native `viewsWelcome` scaffolding was removed by 004 T013.
