# Implementation Plan: Connection and sign-in

**Spec**: [spec.md](spec.md) · **Architecture**: [../../docs/architecture.md](../../docs/architecture.md) · **Status**: Draft

## Technical context

- Remote detection uses the VS Code git extension API (`vscode.git`, version 1): wait for `state` to be initialized and remotes to be present, 30 s at most (FR-003).
- Sign-in: `vscode.authentication.getSession('microsoft', ['499b84ac-1321-427f-aa17-267ca6975798/.default'], { silent: true, account })` for every request; `createIfNone` only from the Sign in command (FR-008). The chosen account (id, label) in `globalState`.
- PAT fallback: `context.secrets` key `romeo-azdo.pat:<org>` (FR-011). Sent as Basic auth.
- Identity: `GET {org}/_apis/connectionData` once per session (API-ORG-5).

## Constitution check

I (no process names): n/a. II: unknown remote → "no project chosen", never an error. III: no writes. IV: one `connectionData` per session. VII: tokens never logged (gateway test).

## Modules

| Module                         | Responsibility                                                                                                                                                                                             | Tests                                                              |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `core/connection/remoteUrl.ts` | parse the URL forms of API-ORG-3 → `{ org, project, repo }`, decode names                                                                                                                                  | every form, `DefaultCollection`, user@host, SSH, non-Azure remotes |
| `core/connection/resolve.ts`   | settings > remote > none; choose `origin` first                                                                                                                                                            | precedence table                                                   |
| `azdo/auth.ts`                 | session cache in memory (expiry − 5 min), 401 → drop and retry once, PAT mode                                                                                                                              | stubbed provider                                                   |
| `azdo/gateway.ts`              | `fetch` wrapper: auth header, error classification (FR-013)                                                                                                                                                | 401, 403 "not materialized", 404 project, network error            |
| `store/connectionStore.ts`     | the connection state (`loading`, `noProject`, `signIn`, `patRefused`, `identityNotAccepted`, `projectNotFound`, `offline`, `error`, `ready`) that every webview turns into its `ViewState` (design system) | every failure class                                                |
| commands                       | `Sign in`, `Sign out`, `Choose project…`, `Use a personal access token…`, `Remove personal access token`                                                                                                   |                                                                    |

## Data model

`Connection { org, project, projectId, source: 'settings'|'remote'|'choice', auth: { kind: 'microsoft', accountId } | { kind: 'pat' } }`, `Me { id, displayName, uniqueName }`.

## Settings

`romeo-azdo.organization`, `romeo-azdo.project` (workspace scope).

## Order of work

1. `remoteUrl` + tests. 2. `gateway` + error classification + tests. 3. `auth` (Microsoft, then PAT). 4. States and commands. 5. Smoke test with F5 against the test organization (sign-in path is not verified yet: spec Assumptions).

## Risks

- MSA-owned organizations may refuse Entra tokens (API-ORG-4, docs): the PAT path is the fallback; verify the VS Code sign-in early.
- Global PATs end in Dec 2026 / Jan 2027: the UI asks for an organization-scoped PAT.
