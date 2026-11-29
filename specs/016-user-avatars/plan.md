# Implementation Plan: User avatars

**Branch**: `main` | **Date**: 2026-11-29 | **Spec**: [spec.md](spec.md)

## Summary

Models carry each person's identity descriptor. `Avatar` asks for the photos of the descriptors it draws, the host reads and keeps them, and each page gets one map of descriptor to `data:` URI. Without an entry, `Avatar` draws today's initials.

## Technical Context

The stack is in docs/architecture.md; nothing is added to it (no new dependency).

**Storage**: a second `CacacheStore` in its own folder (Decisions), and the memory of `AvatarStore`.

**Performance Goals**: 1 request per person drawn, at most 4 in flight, then 1 per 7 days (1 day without a photo). One more per hand-picked person whose descriptor is not known, once.

**Constraints**: CSP unchanged (`img-src data:` is already allowed).

**Scale/Scope**: 100 people, about 6 KB each.

## Constitution Check

- I Any process: nothing depends on it. Pass
- II Unknown means silent: every failure is initials (FR-002, FR-010). Pass
- III Read first: no write. Pass
- IV Budget: no batch is known; on disk, only people drawn in a visible view. Pass
- V Verified facts: API-PPL-2 and API-PPL-3. The Microsoft sign-in cannot be tested outside VS Code: it is the first implementation task and blocks the rest. Pass with that task
- VI Pure logic: descriptors, image checks and expiry in `src/core/avatars`. Pass
- VII Secrets: the token goes only to `vssps.dev.azure.com`; pages get `data:` URIs. `shortenUrl` keeps the path, so it masks descriptors (they identify people). Pass
- IX UI: one variant, with a blocking design task. Pass

## Project Structure

```text
src/
├── azdo/endpoints/avatars.ts     # avatar and descriptor reads
├── azdo/requestLog.ts           # shortenUrl masks descriptors
├── core/avatars/                 # descriptorOf, image check, expiry, with tests
├── core/answers.ts               # IdentityRef: descriptor, _links.avatar
├── core/{myWork,pullRequests,details,timeline,team}/  # models carry the descriptor
├── store/avatarStore.ts          # wanted keys, queue, failures, cache, snapshot
├── views/avatarChannel.ts        # the messages below, shared by the three hosts
├── vscode/{settings,diskCacheSetup}.ts
├── extension.ts
└── webview/
    ├── avatars.tsx               # AvatarProvider: wanted keys, the photo map
    ├── {protocol,detailsProtocol,timelineProtocol}.ts
    ├── {myWork,details,timeline}/App.tsx   # the provider around the page
    └── components/Avatar/        # plus the components that pass the key through
```

**Structure Decision**: one store and one channel, so no view has photo logic of its own.

**UI**

| Component / screen                                                                                                                                                                      | Path                          | Reference                                          | States                                                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Avatar`                                                                                                                                                                                | variant                       | approved `Avatar`; canvas board of the design task | photo, "You" with photo, loading and no photo (initials), image that cannot be drawn (initials), unassigned; `sm` and `md`; over the timeline axis (overlap) |
| Marker, TaskRow, DetailsTaskRow, WorkItemCard, PullRequestCard, DetailsHeader, FieldList, BeforeCompletion, PersonSection, PeoplePicker, TimelineAxis, TimelineChildRows, details `App` | no visual change of their own | the same components                                | pass the key to `Avatar`                                                                                                                                     |

## Decisions

- **Key: the descriptor**, from `descriptor`, else the last segment of `_links.avatar.href` (PR reviewers have no `descriptor`, API-PPL-3); the user's is `subjectDescriptor` of the connection data. Rejected: the identity id, which needs one more request per person; the name, forbidden by FR-003.
- **Hand-picked people** (015 settings: id only): the descriptor of the members read, else one `graph/descriptors/{id}` read, kept on disk without expiry. The setting's shape does not change.
- **Who is drawn**: `Avatar` registers its key with `AvatarProvider`, which posts the new keys together. Rejected: one collector per view model, to keep in step with the drawing.
- **Size `medium`** (44 px, 6 KB): sharp at 18 px on a 2× screen. `small` (34 px) is not, `large` (220 px) is 134 KB (API-PPL-2).
- **Own cache folder** `avatars/`, capped at 10 MB, keyed by organization, account and descriptor. 006/FR-005 keeps only answers that can no longer change, and a photo can; its own folder is also deleted whole (FR-011, FR-012). The clear cache command clears both.
- **Expired entries** are posted at once and read again behind (FR-008). "No photo" is kept as an entry without an image.
- **Outcomes**: 200 with `isAutoGenerated: false` and a valid image: photo. 404, generated, not an image or over 256 KB: no photo, kept 1 day. 401 and 403: stop for the organization until reload or sign-in change. Anything else: not kept, one hour before the next try.
- **Valid image**: PNG, JPEG, GIF or WebP by its first bytes; never SVG.
- **After the view's data** (FR-006): keys come from what is drawn, so the data is already there; the queue waits 500 ms more and stops while `gateway.throttledUntil` is set.
- **Drawing**: an `img` over the initials, the same box, `alt=""`; `onError` removes it. The root keeps its role, label and tooltip (FR-005).
- **Details `avatar` URLs**: the unused `avatar` of `header.ts` and `fields.ts` (an `imageUrl`) is replaced by the key.

## Data

```ts
type PersonKey = string; // a descriptor: /^[a-z0-9]{2,10}\.[A-Za-z0-9_-]+$/i

interface KeptAvatar { image?: string /* data: URI; absent: no photo */; readAt: number }

// AvatarStore
want(keys: readonly PersonKey[]): void;
photos(): ReadonlyMap<PersonKey, string>;
onDidChange: Event<readonly PersonKey[]>;
setEnabled(on: boolean): Promise<void>; // off: queue dropped, folder cleared
reset(): Promise<void>;                 // sign-out: the same
```

`Avatar` gains `person?: PersonKey`; "You" takes the user's key from the provider. Cards, rows, PRs, marks, people and axis days gain an optional key next to the name. A change of organization or account empties the memory.

## Messages

- page → host `avatarsWanted { keys }`: at most 200, each checked against the `PersonKey` pattern; ignored from a hidden view.
- host → page `avatars { enabled, me?, photos }`: changed entries only; the full set when the page is ready; `enabled: false` empties the page's map.
- setting `ado.avatars.showPhotos` (boolean, default `true`, scope `application`): "Show people's Azure DevOps photos. Off: their initials, and the kept photos are deleted."

## Checks

1. First task, before the rest: in the extension development host, signed in with Microsoft, the avatar read answers 200 and 404 as in API-PPL-2. Record the result there.
2. Sidebar, Details and timeline: the identity with a photo shows it, the one without shows initials, "You" has the ring.
3. Reload: photos show and the usage report has 0 `avatars` requests.
4. Setting off with the three views open: initials within 1 second, empty folder; on: photos return.
5. Offline, and a PAT without the Graph scope: initials, no message, no repeated request.
6. Sign out, and clear cache: the folder is empty.
