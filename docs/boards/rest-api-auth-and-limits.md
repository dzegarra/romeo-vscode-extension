# REST API: authentication, limits, the APIs that matter

Page paths are under `https://learn.microsoft.com/en-us/azure/devops/` unless a full URL is given. Docs read 2026-11-14.

## Authentication

- Microsoft recommends **Microsoft Entra ID** tokens (MSAL; device code for headless tools) and PATs "sparingly" (`integrate/get-started/authentication/authentication-guidance`). Resource id `499b84ac-1321-427f-aa17-267ca6975798`; ask for `/.default`. Tokens are opaque (encrypted since summer 2025): never parse them.
- **Entra apps "don't natively support Microsoft account (MSA) users for the Azure DevOps resource"** (`…/authentication/entra-oauth`). Organizations owned by personal accounts, like the test organization, may refuse Entra tokens: seen as API-ORG-4. Whether the VS Code Microsoft sign-in works there is an open question.
- **Azure DevOps OAuth** (the old app registration flow): no new apps since 2025, full deprecation in 2026 (`…/authentication/oauth`). Do not use.
- **PATs**: sent as Basic auth with `:` + token, base64. **Global PATs** (valid for all organizations) are being retired: the docs give December 1, 2026 and January 27, 2027 on different pages. Organization-scoped PATs stay. Scopes: `vso.work` (read work items, queries, boards, paths), `vso.work_write` (+ create/update and board metadata), `vso.work_full` (+ backlogs, plans, metadata), `vso.analytics`.
- For the extension: VS Code's Microsoft sign-in first (Entra), an organization-scoped PAT as fallback (001/FR-011).

## Rate limits

- Unit: TSTU, "the average load of a typical user over five minutes". Limit: 200 TSTUs per sliding 5 minutes per identity. Beyond it, requests are **delayed** (ms to 30 s), then **blocked** with 429 `TF400733` (`integrate/concepts/rate-limits`).
- Headers: `X-RateLimit-Resource`, `X-RateLimit-Delay` (only once delayed), `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` (epoch), `X-RateLimit-Cost` (TSTUs of this request), `Retry-After` (seconds; can come with a 200). All but `Delay` arrive before delays start, so a client can slow down early.
- Measured costs (API-LIM-4): WIQL ≈ 0.07 TSTU, a 12-item batch ≈ 0.03–0.06, a single item GET ≈ 0.07, the project type list 0.18; 200 TSTUs leave about 2,600 queries per 5 minutes for one user.
- "Queries and individual get work item calls" are the top cause of throttling; use batches and the reporting APIs. Keep queries under 30 s (`integrate/concepts/integration-bestpractices`).

## Work items

| Need | API | Notes |
| --- | --- | --- |
| Read many | `POST _apis/wit/workitemsbatch` | 200 ids, `fields` xor `$expand` (`None`, `Relations`, `Fields`, `Links`, `All`), `asOf`, `errorPolicy: Omit` (API-WI-1, API-WI-2) |
| Update | `PATCH {project}/_apis/wit/workitems/{id}` | `application/json-patch+json`; ops `add`, `remove`, `replace`, `move`, `copy`, `test`; `{ "op": "test", "path": "/rev", "value": N }` first for optimistic concurrency; paths `/fields/<ref>`, `/relations/-` (append), `/relations/{index}`; query options `validateOnly`, `bypassRules`, `suppressNotifications`, `$expand`. 10,000 revisions max per item through REST. |
| Create | `POST {project}/_apis/wit/workitems/${type}` | same patch body |
| Update many | `POST _apis/wit/$batch` | per-item results, not atomic; a stale `test /rev` → 412 `VS403351`; one missing id fails all (API-BULK-1) |
| People picker | `POST _apis/IdentityPicker/Identities` (preview) | prefix search; Graph users and team members for lists (API-PPL-1) |
| History of one item | `GET …/workItems/{id}/updates` | API-WI-6 |
| **Sync everything** | `GET {project}/_apis/wit/reporting/workitemrevisions` | pages with `continuationToken` until `isLastBatch`, then poll the same token later; `fields`, `types`, `includeDeleted`, `includeLatestOnly`, `startDateTime`, `$maxPageSize` (API-WI-12) |
| Links changed | `GET {project}/_apis/wit/reporting/workitemlinks` | API-WI-7 |
| Comments | `{project}/_apis/wit/workItems/{id}/comments` (`7.1-preview`) | API-WI-11 |
| Metadata | `wit/workitemtypes`, `…/states`, `wit/fields`, `wit/workitemtypecategories`, `wit/workitemrelationtypes`, `wit/classificationnodes` | API-PROC-* |

## Work (Agile tools)

`{project}/{team}/_apis/work/…`: `backlogconfiguration`, `backlogs`, `teamsettings`, `teamsettings/teamfieldvalues`, `teamsettings/iterations` (`$timeframe=current`), `…/iterations/{id}/workitems`, `…/capacities`, `…/teamdaysoff`, `boards`, `boards/{board}/columns`, `…/rows`, `…/cardsettings`, `…/cardrulesettings`, `boards/boardparents`, `plans` (Delivery Plans: up to 20 team backlogs, cross-project, dependency lines for Predecessor/Successor only). Verified ones: API-TEAM-*, API-BOARD-*, API-PLAN-1. Saved queries: API-QRY-1.

## Analytics (OData)

`https://analytics.dev.azure.com/{org}/{project}/_odata/v4.0-preview/` (or `v2.0`). Entities `WorkItems`, `WorkItemRevisions`, `WorkItemSnapshot` (one row per item per day, aggregate only), `WorkItemBoardSnapshot`, `WorkItemLinks` (current links only), `Areas`, `Iterations`, `Teams`, `Tags`, `Users`, `Dates`. Needs Basic access, read-only, up to ~30 s behind, pages of 10,000 via `@odata.nextLink`, GET URLs ≤ 3,000 chars, always `$select` or `$apply`, filter dates with a time zone or `…DateSK` (`report/extend-analytics/odata-query-guidelines`). Good for burndown, cycle time and history; not for live views. Verified with a PAT (API-ANA-1 to API-ANA-3): dates come in the organization's time zone (the only way found to learn it), snapshots need an aggregation, the default lane is "Default Lane".

## Service hooks

Work item events (created, updated, commented, deleted, restored) can be pushed to a webhook; creating subscriptions needs project administrator rights by default (`service-hooks/overview`). Not useful for a desktop extension (no public endpoint), noted for completeness.
