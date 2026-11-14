# Architecture

The technical choices every plan (`specs/NNN/plan.md`) builds on. A plan that needs to depart from one says so and updates this file in the same change.

## Stack

| Concern | Choice | Why |
| --- | --- | --- |
| Language | TypeScript 7 (the native compiler), `strict`; `tsc --noEmit` only checks types, the bundler emits | VS Code's own language; types for the API payloads; fast type checks |
| Runtime | VS Code ≥ 1.95 (Node 20), desktop and remote; no web extension in phase one; development on Node 22 (Vite 8 needs ≥ 20.19) | `vscode.authentication` with the Microsoft provider, git extension API |
| Bundler | Vite 8 (Rolldown), `vite build` only (no dev server): one CommonJS bundle `dist/extension.js`, target `node20`, `vscode` and `node:*` external, dependencies bundled | one config shared with the tests |
| Tests | Vitest 5 for pure modules, configured in the same `vite.config.mts`; `@vscode/test-electron` for a few smoke tests | pure logic is most of the code (constitution VI) |
| Lint / format | Oxlint with its recommended set (category `correctness`, type-aware rules through `oxlint-tsgolint`, built on the TypeScript 7 compiler), plus one project rule: `src/core/` imports neither `vscode` nor `src/azdo/`; oxfmt with its defaults (Prettier-compatible, width 100), pinned to an exact version | `typescript-eslint` does not support TypeScript 7; one toolchain and one editor extension (`oxc.oxc-vscode`) for lint and format; defaults, so no style debates |
| UI, phase one | native `TreeView` + status bar + QuickPick | theme, keyboard and screen readers for free; webviews (React) only when a view needs a custom layout (boards, timelines), in a later phase |
| HTTP | the global `fetch` of Node 20, through one gateway module | no dependency; one place for auth, logging, throttling (006/FR-001) |
| License | MIT | |

No runtime dependencies in phase one beyond VS Code and Node.

## Modules

```
src/
  extension.ts            activation: wires everything, nothing else
  azdo/                   talking to Azure DevOps
    gateway.ts            the only module that calls fetch: auth header, retries, throttling, request log
    auth.ts               VS Code Microsoft session or PAT from SecretStorage (001)
    endpoints/            typed wrappers per API area (wit, work, core), no logic
  core/                   pure logic, no vscode import, each with *.test.ts
    connection/           remote URL parsing (001)
    process/              ProcessModel, TeamBacklogModel, state categories (002)
    sprints/              team sprints, grouping, days left (003)
    myWork/               the sprint list builder (004)
    links/                relation parsing (005)
    freshness/            watermarks, cache policy, budget (006)
  vscode/                 thin adapters to VS Code APIs (git extension, settings, secrets)
  store/                  in-memory state + caches; emits change events
  views/                  TreeDataProviders, status bar, commands (thin)
test/fixtures/            recorded, anonymized answers of the test organization, one folder per project
```

Rules:

- `core/` never imports `vscode` or `azdo/`; it receives plain data and returns plain data.
- `views/` never calls Azure DevOps; it reads the store and posts commands.
- Every request names its feature (006/FR-002).

## Data flow

1. `extension.ts` resolves the connection (001) and the signed-in identity.
2. The store loads the process model and team data (002, 003) through `azdo/endpoints`, caching them.
3. The store runs the "my work" query and batch reads (004, 005), builds the model with `core/myWork`, and emits a change.
4. The TreeView redraws from the model; a poller (006) asks "changed since" while the view is visible.

## Fixtures

Recorded with the test organization's PAT (never committed), saved as JSON per project and process, with identities, e-mails and display names replaced by placeholders before commit. A fixture is re-recorded when a verified fact changes.

## Open choices

- Minimum VS Code version: 1.95 is a proposal; lower if a target user needs it.
- Telemetry: none in phase one.
