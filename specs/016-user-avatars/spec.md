# Feature Specification: User avatars

**Feature Branch**: `main` (solo project) | **Created**: 2026-11-29 | **Status**: Draft

**Input**: "I want to see the avatars of the users. See their initials only when the users do not have avatars or these can't be obtained."

Every place that draws a person (sidebar, Details, Sprint timeline) shows the photo the person has in Azure DevOps. Their initials stay for who has none, or when it cannot be obtained. A setting turns photos off. **Out of scope**: uploading or changing a photo, photos of groups and teams, images in comments, larger avatars, a profile card.

**UI path**: variant of `Avatar` (`src/webview/components`), used by every screen. Its design needs the owner's approval before any view code (constitution IX).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - See people's photos (Priority: P1)

Wherever a person is drawn, at 20 or 22 px (16 px in compact timeline rows), the user sees their photo. Views open with initials at once; a photo takes the place of the initials when it arrives, and nothing moves.

**Why this priority**: it is the feature.

**Independent Test**: on the test organization, an item assigned to the identity with a photo shows it in the sidebar, Details and the timeline; an item of the identity without one shows initials.

**Acceptance Scenarios**:

1. **Given** a person with a photo, **When** a view showing them opens, **Then** every avatar of theirs in it becomes the photo.
2. **Given** a person without a photo, **Then** they keep their initials and colour; the image Azure DevOps generates for them is never shown.
3. **Given** the user has a photo, **Then** "You" is the photo with a ring in the accent colour; without one, the accent "Y" of today.
4. **Given** photos that cannot be obtained (offline, refused, throttled), **Then** initials stay, with no message and no other effect on the view.
5. **Given** photos already kept, **When** the window reloads, **Then** they show without a request.

---

### User Story 2 - Turn photos off (Priority: P2)

A setting of the extension, on by default, chooses between photos and initials only.

**Why this priority**: small photos are not for everyone, and some prefer no colleagues' photos on their disk.

**Independent Test**: with a view open, turn the setting off: every avatar becomes initials without a reload, and no photo request is made from then on.

**Acceptance Scenarios**:

1. **Given** photos shown, **When** the setting is turned off, **Then** the open views show initials at once and the kept photos are deleted.
2. **Given** the setting off, **When** it is turned on, **Then** photos appear as in US1, without a reload.

### Edge Cases

- A person known only by name (no identity in the data read): initials.
- Two people with the same display name: each has their own photo; never one for the other.
- Service accounts and groups: initials.
- Unassigned: the ring with a glyph, as today.
- The user switches organization or account: photos of one are never shown for another, pages already open included.

## Requirements _(mandatory)_

- **FR-001**: Every `Avatar` of a person MUST show their Azure DevOps photo when it is known, at every size, in every view.
- **FR-002**: A photo MUST be shown only when Azure DevOps says it is not generated (API-PPL-2). In every other case, loading and failure included, the avatar MUST be today's initials (or glyph), with no message.
- **FR-003**: Photos MUST be matched to a person by identity, never by display name. An identity that is not known means initials.
- **FR-004**: "You" with a photo MUST have an accent ring. The colour taken from a person's name (timeline rails) MUST NOT change.
- **FR-005**: The tooltip, the accessible name and the size of an avatar MUST be the same with a photo as with initials.
- **FR-006**: No view may wait for a photo: photos load after the view's own data, and their arrival MUST NOT move anything or lose scroll, focus or fold state.
- **FR-007**: Photos MUST be read by the extension's process, through its request gateway, only from Azure DevOps (constitution VII). Views get image data, never a token or a remote address. The request log shows no descriptor or identity id.
- **FR-008**: Photos MUST be kept on disk 7 days, and "no photo" answers 1 day, per organization and account, shared by all views. A kept photo past its time stays shown while it is read again.
- **FR-009**: A photo MUST be read only for people drawn in a visible view, once per person at a time, at most 2 in flight, never while another request of the organization waits for a slot, and never while the organization is throttled (006).
- **FR-010**: Beyond the gateway's own single retry, a failed read MUST NOT be repeated for one hour. A refusal for lack of permission stops all photo reads of that organization until the window reloads or the sign-in changes.
- **FR-011**: A user setting, on by default, MUST turn photos off: no photo request, initials everywhere, and the kept photos deleted. This covers every request of this feature, descriptor reads included, and a read in flight keeps nothing. A change MUST apply to open views without a reload.
- **FR-012**: Deleting the extension's cache or signing out MUST also delete the kept photos, in every window: none may write one back afterwards.
- **FR-013**: `Avatar` MUST have stories for photo, "You" with photo, a photo that cannot be drawn and initials, at every size, dark and light. Photos in stories and tests MUST be drawn images, not real people.

### Request budget (constitution IV)

There is no verified batch for photos, so one request per person, feature `avatars` in the request log. First use with 20 people: 20 requests, in the background. Then none until the 7 days (1 day without photo) pass. Views hidden or the setting off: 0.

## Success Criteria _(mandatory)_

- **SC-001**: On the test organization, 100% of the avatars of the identity with a photo show it, and 0 generated images are shown, in the sidebar, Details and timeline.
- **SC-002**: A view with 20 people whose photos are kept costs 0 photo requests after a reload.
- **SC-003**: The time until a view shows its content, photos on and off, differs by at most 50 ms (median of 5 loads each).
- **SC-004**: With photo reads failing, every view is identical to today's.
- **SC-005**: The setting changes every open view within 1 second, and while it is off the usage report shows no `avatars` request.

## Assumptions

- Owner's decisions (2026-11-29): avatars of 20 and 22 px (16 and 18 px were too small to recognise a face); photos at every size, with a setting to turn them off; photo and accent ring for "You"; disk, 7 days.
- API-PPL-2 is verified with a personal access token and Microsoft accounts only. The first implementation task verifies it with the extension's Microsoft sign-in (it needs VS Code); Entra accounts are not in the test organization and stay "not verified" until one is available. If refused there, FR-002 gives initials.
- Which identity data each view already reads, and what it must carry for FR-003, is for the plan. Only a hand-picked person (015) whose identity is not in the data read costs one request more, once (API-PPL-3), and again after the kept photos are deleted.
- Nothing depends on the process, so the four test projects behave alike.
