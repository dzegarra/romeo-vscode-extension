# Work items: fields, links, tags, comments

Page paths are under `https://learn.microsoft.com/en-us/azure/devops/boards/`.

## Fields

- Always use **reference names** (`System.State`); labels and names can differ and labels can be renamed. Custom fields are `Custom.<Name>`. Field names: ≤ 128 chars, no `.,;'`:~/\*|?"&%$!+=()[]{}<>` (`work-items/work-item-fields`).
- Field metadata, operators included: API-WI-14. Types seen: string, integer, double, dateTime, boolean, html, plainText (Tags), history, treePath, identity (string + `isIdentity`).
- **System fields** worth knowing: `System.Id`, `Rev`, `Watermark`, `Title` (≤ 255), `Description` (HTML), `WorkItemType`, `TeamProject`, `State`, `Reason`, `AssignedTo`, `CreatedBy/Date`, `ChangedBy/Date`, `RevisedDate`, `AreaPath/AreaId`, `IterationPath/IterationId`, `Tags`, `Parent`, `History`, `CommentCount`, `RelatedLinkCount`, `ExternalLinkCount`, `HyperLinkCount`, `AttachedFileCount`, `RemoteLinkCount`, `BoardColumn`, `BoardColumnDone`, `BoardLane`.
- **Common process fields**: `Microsoft.VSTS.Common.Priority` (1–4, docs disagree on 1–3), `Severity` ("1 - Critical" … "4 - Low"), `StackRank` / `BacklogPriority`, `ValueArea` (Business, Architectural), `Risk`, `TimeCriticality`, `BusinessValue`, `Activity` / `Discipline`, `AcceptanceCriteria` (HTML), `Microsoft.VSTS.TCM.ReproSteps` and `SystemInfo` (Bug, HTML), estimates `Microsoft.VSTS.Scheduling.Effort` / `StoryPoints` / `Size` / `OriginalEstimate` / `RemainingWork` / `CompletedWork` (no enforced unit), dates `ActivatedDate`, `ResolvedDate`, `ClosedDate`, `StateChangeDate`, `StartDate`, `TargetDate`, `DueDate`, `FinishDate`. CMMI adds `Microsoft.VSTS.CMMI.*` (Blocked, Committed, Triage, TaskType, RequiresReview, RequiresTest…) (API-WI-4).
- Analytics does not support HTML or plain-text fields.
- Rich text written empty through REST (`<div><br></div>`, `&nbsp;`) is stored as empty (API-WI-8). Date fields keep the instant sent, in UTC (API-WI-9).

## Links

| Name (forward / reverse)                     | Reference                                          | Topology   | Rules                                                |
| -------------------------------------------- | -------------------------------------------------- | ---------- | ---------------------------------------------------- |
| Child / Parent                               | `System.LinkTypes.Hierarchy-Forward` / `-Reverse`  | tree       | one parent; no cycles                                |
| Successor / Predecessor                      | `System.LinkTypes.Dependency-Forward` / `-Reverse` | dependency | no cycles; cross-project OK; shown on Delivery Plans |
| Duplicate / Duplicate Of                     | `System.LinkTypes.Duplicate-Forward` / `-Reverse`  | tree       | one original                                         |
| Related                                      | `System.LinkTypes.Related`                         | network    |                                                      |
| Affects / Affected By (CMMI)                 | `Microsoft.VSTS.Common.Affects-*`                  | dependency |                                                      |
| Tested By / Tests                            | `Microsoft.VSTS.Common.TestedBy-*`                 | dependency |                                                      |
| Produces For / Consumes From, Remote Related | `System.LinkTypes.Remote.*`                        |            | other organization, same Entra tenant                |

Verified list: API-PROC-10. Limits: 1,000 links per item. A link change does not change `rev` or `ChangedDate` (API-WI-5); `reporting/workitemlinks` reports it (API-WI-7).

**Development links** (`ArtifactLink`, `attributes.name`): Branch, Commit / Fixed in Commit, Pull Request, Tag, Build, Found in build, Integrated in build, Integrated in release environment, Changeset, Versioned item, Test Result, Wiki page, GitHub Commit / Issue / Pull Request. They are created from the Development section, or by `#<id>` in commit messages and PR descriptions (`backlogs/connect-work-items-to-git-dev-ops`). URL formats (verified, API-DEV-1): `vstfs:///Git/Ref/{project}%2F{repo}%2FGB{branch}`, `vstfs:///Git/Commit/{project}%2F{repo}%2F{sha}`, `vstfs:///Git/PullRequestId/{project}%2F{repo}%2F{pr}`; decode `%2F` case-insensitively. `#<id>` in a commit message links the commit to each item; a PR created with `workItemRefs` links itself (API-DEV-2). Development links raise the revision, work item links don't (API-DEV-3).

## Tags

≤ 400 chars, no `,` or `;`; case-sensitive; 100 per item and 100 new ones per save (TF401243); don't start with `@`; per project (API-WI-13); tags and PR labels share 150,000 per organization; deleted only through the REST `tags` API (`queries/add-tags-to-work-items`); renaming or deleting a tag there changes every item **without raising its revision** (API-WI-13). WIQL: only `Contains` / `Does Not Contain` (API-WIQL-11).

## Comments, history, mentions

- Comments API: `{project}/_apis/wit/workItems/{id}/comments` (`7.1-preview`); a comment raises `rev`, `ChangedDate`, `CommentCount` and lands in `System.History` (API-WI-11). Query them with `[System.History] CONTAINS WORDS '…'`.
- Mentions: `@person` or group, `#123` items, `!45` pull requests. Through the API a person mention is HTML, `<a href="#" data-vss-mention="version:2.0,{identity id}">@Name</a>`, posted with `?format=html`; plain `@<id>` text is not a mention (API-WI-11).
- History: every save is a revision (API-WI-6). The REST API refuses updates past 10,000 revisions of an item (`integrate/concepts/integration-bestpractices`).
- Following: per user; Subscribed, Not subscribed, Custom; `[System.Id] IN (@Follows)`.

## Removed, deleted, destroyed

- Removed (a state): hidden from backlogs and boards, still in queries. Not in Basic or CMMI.
- Deleted: goes to the Recycle Bin, not queryable, restorable with all fields (area/iteration reset to root if their node is gone). Needs "Delete and restore work items".
- Destroyed: gone for good; needs "Permanently delete work items" (`backlogs/remove-delete-work-items`).
- Through REST: delete → recycle bin, links vanish from the other items too, `?destroy=true` destroys at once, restore = `PATCH recyclebin/{id} { IsDeleted: false }` (API-DEL-1, API-DEL-2).
- Changing type or moving to another project is a field write (`System.WorkItemType`, `System.TeamProject` with area, iteration and, across processes, the type); the id stays (API-DEL-3).
