# Contract: messages of the details panel

Typed in `src/webview/detailsProtocol.ts`, a discriminated union validated by the host before use (docs/architecture.md, data flow).

## Host → page

| Type    | Payload                         | When                                         |
| ------- | ------------------------------- | -------------------------------------------- |
| `state` | `DetailsViewModel` (data-model) | on every change of the panel's item or facts |

## Page → host

| Type              | Payload                                                                                                 | Effect                                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `ready`           | —                                                                                                       | the host posts the latest state                                                                                    |
| `open`            | `id`                                                                                                    | the reused panel shows that item (pushes history)                                                                  |
| `back`            | —                                                                                                       | the reused panel shows the previous item                                                                           |
| `pin`             | —                                                                                                       | the current item moves to a pinned tab                                                                             |
| `moveState`       | `to` (state name), `rev`                                                                                | state write (FR-007); `rev` is the revision the page showed                                                        |
| `addTask`         | `title`, `taskType?`                                                                                    | child creation (FR-014)                                                                                            |
| `action`          | `createBranch` \| `createPullRequest` \| `publish` \| `openPullRequest` \| `checkout` \| `deleteBranch` | runs 007/008's command for this item (FR-009)                                                                      |
| `openWeb`         | `id?`                                                                                                   | the item's (or a linked item's) web page                                                                           |
| `openLink`        | `url`                                                                                                   | a design link or a link of the rich text, through `vscode.env.openExternal` after a scheme check (http/https only) |
| `reload`          | —                                                                                                       | re-reads the item and its linked items                                                                             |
| `signIn`          | —                                                                                                       | starts the sign-in (`ado.signIn`); the page's Sign in button                                                       |
| `activityVisible` | —                                                                                                       | the activity section scrolled into view: read it once                                                              |

## Sidebar page → host (changed)

| Type          | Payload | Effect                                                                                                                         |
| ------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `openDetails` | `id`    | from the card's id, its hover Open icon, or the Open entry of its context menu (`data-vscode-context`, menu `webview/context`) |

The existing `open` of the sidebar (browser) stays for See in Azure DevOps.
