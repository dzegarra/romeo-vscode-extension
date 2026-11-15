# WIQL as it really behaves

Docs: `boards/queries/wiql-syntax`, `query-operators-variables`, `query-by-date-or-current-iteration`, `linking-attachments`, `titles-ids-descriptions` (under `https://learn.microsoft.com/en-us/azure/devops/`). Where the docs and the REST API disagree, the verified behaviour (API ids) is written here.

## Shape

```
SELECT [System.Id] FROM WorkItems
WHERE [System.TeamProject] = @project AND …
ORDER BY [Microsoft.VSTS.Common.StackRank] ASC, [System.Id]
ASOF '2026-11-14T12:00:00Z'
```

```
SELECT [System.Id] FROM WorkItemLinks
WHERE [Source].[System.Id] = 12
  AND [System.Links.LinkType] = 'System.LinkTypes.Hierarchy-Forward'
  AND [Target].[System.State] <> 'Closed'
MODE (Recursive)
```

- `POST {org}/{project}[/{team}]/_apis/wit/wiql[?timePrecision=true&$top=N]`, body `{ "query": "…" }`. The answer has ids only (`workItems` or `workItemRelations`) and `asOf`. Read fields with the batch API.
- **Always add `[System.TeamProject] = @project`**: the URL's project does not scope the query (API-WIQL-1). A query with no `WHERE` returns the whole organization.
- Keywords and field names are case-insensitive. Maximum length 32K characters. Queries over 30 s fail with `VS402335`.
- Strings in single quotes; a quote inside is doubled (API-WIQL-10). In a JSON body, backslashes of paths are doubled.
- Dates: ISO 8601 works in any locale; without a zone they are read in the caller's zone; `'…Z'` for UTC. A time needs `timePrecision=true` (API-WIQL-6).
- `1=1` is invalid; to match everything, use a real condition such as `[System.Id] > 0` (API-WIQL-9).

## Operators

| Field type                                  | Operators                                                                                                                                                         |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| string, integer, double, dateTime, identity | `=`, `<>`, `>`, `<`, `>=`, `<=`, `IN (…)`, `NOT IN`, `[Field] = [OtherField]`; strings and identities also `CONTAINS`, `NOT CONTAINS`, `IN GROUP`, `NOT IN GROUP` |
| treePath (Area, Iteration)                  | `=`, `<>`, `UNDER`, `NOT UNDER`, `IN`, `NOT IN`                                                                                                                   |
| html, history                               | `CONTAINS WORDS`, `NOT CONTAINS WORDS` (and `IS EMPTY` / `IS NOT EMPTY`, docs)                                                                                    |
| plainText (Tags)                            | `CONTAINS`, `NOT CONTAINS`                                                                                                                                        |
| boolean                                     | `=`, `<>` (values `True` / `False`)                                                                                                                               |

The exact list for a field is its `supportedOperations` (API-WI-14).

- `CONTAINS`: substring, slow (table scan). `CONTAINS WORDS`: full-text, whole words, no stemming, trailing `*` wildcard, terms ≤ 100 chars (API-WIQL-11).
- `EVER [Field] = 'x'`: had that value in any revision. The infix `WAS EVER` is refused over REST (API-WIQL-10).
- `IN GROUP`: a type category (`'Microsoft.RequirementCategory'`), a team (`'[Project]\Team'`, members) or a security group. **Not** state categories (API-WIQL-5, API-WIQL-12).
- Identity values: sign-in name, display name, or `'Name <email>'`; never the identity id (API-WIQL-9).
- `NOT` before `CONTAINS`, `UNDER`, `IN`; `EVER` can't be negated.

## Macros (all verified over REST unless marked)

| Macro                                                                               | Use                                                            |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `@Me`                                                                               | identity fields                                                |
| `@project`                                                                          | `[System.TeamProject] = @project`                              |
| `@Today`, `@Today - n`                                                              | dates, local midnight                                          |
| `@StartOfDay`, `@StartOfWeek`, `@StartOfMonth`, `@StartOfYear`, with `('±n<unit>')` | dates (units y, M, w, d, h, m)                                 |
| `@CurrentIteration`, `@CurrentIteration('[Project]\Team')`, `± n`                   | iteration of the URL's team or the named team (API-WIQL-2, -3) |
| `@TeamAreas('[Project]\Team')`                                                      | `[System.AreaPath] IN (@TeamAreas(…))` (API-WIQL-4)            |
| `@Follows`, `@MyRecentActivity`, `@RecentMentions`                                  | `[System.Id] IN (…)`; recent = 30 days                         |
| `@RecentProjectActivity`                                                            | up to 5,000 ids (docs; not run)                                |

## Link modes

`MustContain` (default: source, link and target all match), `MayContain` (sources even without a match), `DoesNotContain` (sources with no matching link), `Recursive` (tree, `Hierarchy-Forward` only; no `ORDER BY`, no `ASOF`). Verified: API-WIQL-8, API-WIQL-13.

## History

`ASOF '<time>'` answers as of that moment (not with `Recursive`); `EVER` matches past values (API-WIQL-7).

## Recipes

- My work in a team's current sprint: `[System.TeamProject] = @project AND [System.AssignedTo] = @Me AND [System.IterationPath] = @CurrentIteration('[P]\Team')`.
- Changed since a watermark: `… AND [System.ChangedDate] >= '<asOf>'` with `timePrecision=true` (misses link-only changes).
- Items of a level: `[System.WorkItemType] IN GROUP 'Microsoft.RequirementCategory'`.
- Open items: `[System.State] NOT IN ('<Completed and Removed state names of the types, from the metadata>')`.
- Items with no children: a `WorkItemLinks` query with `MODE (DoesNotContain)`.
