# Feature Specification: Rendering and diagnostics

**Feature Branch**: `037-render-and-diagnostics`

**Created**: 2026-12-07

**Status**: Draft

**Input**: The second half of the 2026-12-07 architecture review, after [036](../036-data-layer/spec.md) (the host's shared data layer): what the pages receive and redraw, long lists, and the two tools that show the extension's cost, the usage report and the request log (006 story 3, FR-001, FR-012).

**Today** (2026-12-07):

- **Pages**: each view's host builds the whole view model and posts it on every change. VS Code copies it twice on the way (to its window as JSON, then into the page), so it arrives as all-new objects and every component re-renders, whatever changed. `memo` is used in one file.
- **Usage report** ("Show Azure DevOps usage", Markdown): per feature (last 60 min and session: sent, failed, saved by cache, session cost in TSTU), per minute (averages over 60 and 15 min, a table of the last 15 min), failures, throttling, disk cache size. This window only, this session only (at most 5,000 records in memory). The old project had the same report, with a 5-minute average.
- **Request log** (Output channel "Romeo", setting `diagnostics.logRequests`, off by default; command "Show request log"): one line per request with time, method, status, duration, feature, host and path without query values, throttling. Answers served from cache do not appear. `diagnostics.logAnalytics` adds the Analytics filter and counts.

Owner decisions of 2026-12-07:

1. Libraries: **Zustand** for each page's state, **TanStack Virtual** for long lists, a well-known diff library for patches (036 decision 1: nothing from scratch where a library exists).
2. The report stays **Markdown**, plain, with every range in the same report (5 minutes, last hour, today, 7 days): it is for admins, now and then; function over looks.
3. The log line gets the response size and cache lines by default. **Bodies** (request and response) are logged only behind a separate setting, off by default (they hold titles, names, descriptions and would flood the log). This amends constitution VII.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Measure the views (Priority: P1)

The owner turns on a developer setting and the usage report gains a Views section: per view, the messages posted to its page (count, total and largest size), the time to build each model and the renders of its main components. The numbers taken before story 2 are its baseline.

**Why this priority**: Story 2 is judged against these numbers, and FR-004 uses them to choose where patches pay.

**Independent Test**: With the setting on, open the sidebar, Details and the Planner on a test project, then the report: the Views section lists the three.

**Acceptance Scenarios**:

1. **Given** the setting is off, **When** views update, **Then** nothing is measured and the report has no Views section.
2. **Given** the setting is on, **When** the report opens, **Then** each view shows messages, bytes (total, largest), build time and renders; no title, name or token.

---

### User Story 2 - Pages redraw only what changed (Priority: P1)

When one item changes, each page receives only what changed in its view model, and only the components that show it redraw. A page that missed a message, or was reloaded by VS Code, receives the whole model again.

**Why this priority**: Fewer bytes copied twice between processes and fewer re-renders, in every view.

**Independent Test**: In a browser test of the sidebar with 50 cards, apply a change to one card: that card renders again, the others do not.

**Acceptance Scenarios**:

1. **Given** a page showing 50 cards, **When** one card's state changes, **Then** only that card (and the counts that depend on it) re-render.
2. **Given** a page that was hidden and discarded by VS Code, **When** it is shown again, **Then** it receives the whole model and draws it.

---

### User Story 3 - Long lists draw only what is on screen (Priority: P2)

The Planner, the Capacity planner, the Timeline and the whole-team views draw only the rows in view (plus a margin), so a team of hundreds of items scrolls smoothly. Arrows, sticky headers, keyboard navigation and drag still work.

**Why this priority**: Matters only for large teams; the sidebar's short lists stay as they are.

**Independent Test**: The Planner with 500 items renders only the visible rows; scrolling to the end shows the last row; an arrow to an off-screen item still points the right way.

**Acceptance Scenarios**:

1. **Given** 500 rows, **When** the view opens, **Then** fewer than 100 row components are mounted.
2. **Given** keyboard focus on a row, **When** the user presses End, **Then** the last row scrolls into view and takes focus.

---

### User Story 4 - A usage report admins can trust (Priority: P1)

An admin worried about Azure DevOps limits runs "Show Azure DevOps usage" and sees, in one plain report, how much of the user's limit the extension used: the highest cost in any 5 minutes against the 200 TSTU limit (API-LIM-1), requests sent and saved by cache per feature for the last 5 minutes, the last hour, today and the last 7 days, across every VS Code window of the user.

**Why this priority**: The reason the report exists: it lets admins allow the extension without fear of throttling.

**Independent Test**: Use the sidebar and the Planner in two windows for a while, restart VS Code, run the report: the 7-day and today columns include the earlier session and both windows; the 5-minute peak shows a share of 200.

**Acceptance Scenarios**:

1. **Given** two windows on the same organization, **When** the report opens in one, **Then** its totals include the other window's requests (at most a minute old).
2. **Given** VS Code was restarted, **When** the report opens, **Then** today and 7 days include the earlier sessions; the last 5 minutes and last hour are exact for this window and at most a minute old for the others.
3. **Given** 036's shared copy served an item, **When** the report opens, **Then** the request saved shows under its feature as saved by cache.

---

### User Story 5 - See each request as it happens (Priority: P2)

A developer debugging the extension turns on the request log and sees every request as it is made: by which feature, its status, size and time, the answers served from cache, and the data layer's own steps (saved copy loaded, change check results). With a second setting they also see the bodies.

**Why this priority**: Debugging and support; the log exists, this makes it complete.

**Independent Test**: Turn on the log, open Details on a sidebar card: the log shows a cache line for the fields already held and one request line for the rest, with its size.

**Acceptance Scenarios**:

1. **Given** the log is on, **When** a request answers, **Then** its line shows time, method, status, duration, size, feature, host and path, and throttling when any.
2. **Given** the log is on, **When** an answer is served from cache, **Then** a cache line shows the feature, what was asked and where it came from (memory, disk, saved copy).
3. **Given** the bodies setting is turned on, **When** it is enabled, **Then** a warning says the log will hold private content; requests then also log their body and answer, each cut at 4 KB.

### Edge Cases

- The shared folder cannot be used (some remote setups): the report shows this window only and says so.
- A window crashed without writing its last minute: its totals stop at its last write.
- Requests made outside the extension (the browser, other tools) count against the same limit and are not in the report: it says so.
- Bodies setting on but request log off: nothing is logged.
- A page receives a patch for a model number it does not have: it asks for the whole model.
- A list grows past 100 rows while shown (a filter cleared): it switches to drawing only visible rows without losing scroll or focus.

## Requirements _(mandatory)_

### Functional Requirements

**Measuring**

- **FR-001**: A developer setting, off by default, MUST record per view the messages posted to its page (count, size in bytes, largest), the time to build each model and the renders of its main components, and show them as the report's Views section. It records no content (constitution VII).

**Pages**

- **FR-002**: Each page MUST keep its model in a store that components read by slice, and keep the unchanged parts of a new model as the same objects, so a component whose slice did not change does not render again.
- **FR-003**: The host MUST keep the last model sent to each page and number each message. A page that receives a number it does not follow MUST ask for the whole model; a page shown again after VS Code discarded it receives the whole model.
- **FR-004**: Where FR-001 shows a model over 20 KB, or updates more often than once per poll, the host MUST send only the changes since the last model.
- **FR-005**: UI-only state (folds, selection, scroll) stays in the page as today; data is never edited in the page, only through messages to the host.
- **FR-006**: The Planner, the Capacity planner, the Timeline and the whole-team lists MUST mount only the rows in view plus a margin once a list exceeds 100 rows (the Capacity planner's People board: 16 lanes), keeping arrows (to off-screen rows too), sticky headers, keyboard navigation (Home/End, arrows), drag and drop, and reveal-in-view. The Planner board meets this through its own `renderWindow` windowing.

**Usage report**

- **FR-007**: The report MUST show the highest cost (`X-RateLimit-Cost`, API-LIM-4) in any 5 minutes, today and over 7 days, as TSTUs and as a share of 200 (API-LIM-1), and the current 5 minutes.
- **FR-008**: The per-feature table MUST show, for the last 5 minutes, the last hour, today and the last 7 days: requests sent, failed, saved by cache, and cost. The per-minute table of the last 15 minutes and the failures, throttling and disk cache sections stay.
- **FR-009**: Each window MUST write its per-minute totals (last hour) and per-hour totals (7 days) per organization to the shared folder of 006/FR-014 at most once a minute and when it stops; the report MUST add up every window's file of the organization. Totals hold counts, costs and feature names only.
- **FR-010**: The report MUST say what it cannot count (requests outside the extension, a window that could not write) and name Azure DevOps's own usage page for the user's full consumption [not verified: the page and its path, to check on the test organization before the report names it].
- **FR-011**: "Clear the cache" removes the saved totals; nothing else does before 7 days.

**Request log**

- **FR-012**: Each request line MUST add the answer's size in bytes.
- **FR-013**: An answer served from cache MUST write a cache line: time, feature, what was asked (ids count, path) and the source (memory, disk, shared copy, saved copy, shared record). 036's change check and saved copy MUST write one line per step (saved copy loaded: items and age; check: items changed, links changed).
- **FR-014**: A setting `diagnostics.logBodies`, off by default and only acting while `diagnostics.logRequests` is on, MUST add each request's body and answer, each cut at 4 KB, never a header. Turning it on shows a warning that the log will hold private content. It replaces `diagnostics.logAnalytics`, whose content it covers.

**Constraints**

- **FR-015**: No visible change in the views: every story keeps passing in dark and light themes at its usual width.
- **FR-016**: The report and the default log stay free of tokens, titles, names and query values (006 SC-003); only FR-014's opt-in log holds content.

**Documentation**

- **FR-017**: The last implement chat MUST write the user docs of 036 and 037 from [guide-notes.md](guide-notes.md): the new guide `docs/guide/usage-and-limits.md`, the changes to `troubleshooting.md`, `privacy.md` and `settings.md`, and the page side of `docs/architecture.md`, correcting the notes first where the build differs.

### Key Entities

- **Page model**: the last model sent to a page and its number.
- **Usage totals**: per window and organization, counts and costs per feature per minute (1 hour) and per hour (7 days).
- **Cache line**: time, feature, what was asked, source.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: After one item changes, the message to each open page is at most 10% of that page's whole model (for models over 20 KB), and at most the components showing that item and its counts re-render.
- **SC-002**: The Planner with 500 items keeps fewer than 100 rows mounted and scrolls without dropped frames on the owner's machine.
- **SC-003**: An admin can tell from one report, in under a minute, the user's highest 5-minute share of the limit over the last 7 days and which feature costs most.
- **SC-004**: With the request log on, every request and every cache answer of a Details opening appears in the log within 1 second.
- **SC-005**: Every existing test and story passes; no request budget of an earlier spec goes up.

## Assumptions

- Builds on 036: the shared copy records its savings (036/FR-008) and its change check and saved copy are what FR-013 logs.
- VS Code passes messages to a page as JSON-like data; binary transfer is not used (an encoding step would replace the copy, not remove it).
- Per-hour totals for 7 days are a few KB per window: no size limit needed beyond the cache's.
- No new UI: the report is Markdown and the log is text; virtual lists keep each row's look. No canvas design round.
