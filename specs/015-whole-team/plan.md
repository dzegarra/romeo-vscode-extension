# Implementation Plan: Whole team in the Sprint timeline

**Branch**: `main` · 2026-11-28 · [spec.md](spec.md) · Designs: approved 2026-11-28 (canvas page "Sprint timeline", boards "015 Whole team")

## Summary

A whole-team data layer (`src/core/team/` pure, `src/store/teamWorkStore.ts`) loaded only while a whole-team view is visible (FR-007), giving a snapshot any view draws (FR-009). The timeline adds a scope toggle and People picker, and one section per person; days off last (US4). The Track board reuses store, picker and scope.

## Technical Context

Shared stack (docs/architecture.md); no new dependency. **Performance**: SC-002 (≤ 12 requests for 5 people, 40 items); fan-outs at most 6 in flight. **Scale**: up to 15 people, 100 items, 3 teams, 1 project.

## Constitution Check

- I: query by the team's requirement backlog types (002) and state categories; `noProcessNames.test.ts` extended to `src/core/team`. No old names, people or prefixes.
- II: an unreadable team, Capacity or person gives less, never a warning.
- III: no write; others' rows have no action (FR-010).
- IV: budget in the spec; members, iterations and Capacity kept one hour; closed PRs once; nothing while hidden or in Mine.
- V: Capacity with days off verified first (API-TEAM-19, new); `searchCriteria.minTime` closed list already API-PR-9; members API-PPL-1.
- VI: `src/core/team` pure, tested with the four projects' fixtures and recorded members and Capacity.
- IX UI: every row below has a path and reference; designs pending approval (`/ui-design`), no UI code before it.

## Project Structure

```text
src/
├── azdo/endpoints/
│   ├── teams.ts           # + teamMembers (API-PPL-1)
│   └── work.ts            # + teamCapacity (API-TEAM-15/19); teamDaysOff exists
├── core/team/             # pure, each with *.test.ts; imports nothing from core/timeline
│   ├── scope.ts           # parseScope, scope key
│   ├── people.ts          # setting, toggle, candidates, teams → members, filter
│   ├── query.ts           # WIQL for the chosen people
│   ├── pullRequests.ts    # linked PRs; waiting per person
│   ├── links.ts           # text after the bar
│   ├── summary.ts         # section summary (TIMELINE-25)
│   ├── attempt.ts         # attempt key
│   └── daysOff.ts         # Capacity → per person and axis days off
├── store/
│   ├── teamPeopleStore.ts # setting + scope + members cache; change events
│   ├── teamWorkStore.ts   # request(), snapshot, caches, in-flight limit, feature teamView
│   └── daysOffStore.ts    # Capacity reads per set of team sprints, hourly
├── core/timeline/
│   ├── teamSections.ts    # snapshot → person sections (uses core/team, not the reverse)
│   └── viewModel.ts       # + scope, person sections, read-only rows, days off spans
├── store/timelineController.ts  # + scope, people, request() on draw while visible
├── views/timelinePanel.ts       # + messages below
└── webview/components/  PeopleButton/, PeoplePicker/, ScopeToggle/, PersonSection/ (+ changes)
```

**Structure Decision**: the data layer sits beside 004's and knows nothing of the timeline (SC-004); `core/timeline/teamSections.ts` maps its snapshot. Picker and scope components are generic (Track board).

**UI** (old code in `vscode-azdo-workitems/src/webview-shared/components/` and `src/views/timeline/webview/`):

| Component / screen                               | Path                                                                                              | Reference                               | States                                                                |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------- | --------------------------------------- | --------------------------------------------------------------------- |
| ScopeToggle (Mine / Whole team)                  | variant of old `Segment` (port as-is) on our `DensityToggle` look                                 | old Whole team board                    | two values, disabled while not connected                              |
| PeopleButton ("People N ▾")                      | port as-is                                                                                        | old board                               | none chosen, N chosen, open                                           |
| PeoplePicker                                     | port and generalize: + Teams list                                                                 | old board; new Teams list on the canvas | filter, no match, teams loading/failed, chosen/candidates, Clear      |
| PersonSection (header, rail, summary, OFF marks) | port and generalize of old `Sections.tsx` person header; `Avatar`, `TimelineSection`              | old board                               | folded/open, no items, skeleton rows, user ("You"), days off          |
| TimelineRow, TimelineChildRows                   | variant: read-only, link text after the bar                                                       | old board                               | read-only, CI failed without details, approximate start               |
| Waiting for review (per person)                  | variant of 014's waiting section                                                                  | old board                               | open, folded, absent, publication loading                             |
| TimelineAxis, TimelineRow                        | variant: who-is-off avatars per day; days-off stripes                                             | old board                               | 0, 1–3, +N, user amber; stripes over rows                             |
| TimelineHeader, TimelineFooter                   | variant: header gets scope, People; footer gets team loading, errors + Retry, hint, asleep owners | old board, 014                          | loading, failed, nobody chosen (no runtime text in the header)        |
| Screens/Timeline                                 | variant                                                                                           | old board                               | Whole team: nobody chosen, loading, ready, failed; Mine with days off |

## Decisions

- People and teams: setting `romeo-azdo.team.people` and `romeo-azdo.team.teams` (user level, FR-002); scope in `globalState` `romeo-azdo.team.scope`. Teams resolve to members at load (one hour cache), so a team stays live; rejected a stored member list (goes stale).
- Teams offered: the sidebar's (003), else `$mine` (API-TEAM-1). Candidates: their members and people already chosen.
- Query: 004's builder with `assignedTo IN (people)` instead of `@Me`, the chosen iterations' paths, requirement types incl. bugs per team setting (API-TEAM-5); sign-in name, else display name (quotes doubled). Rejected `IN GROUP` (API-WIQL-12): misses hand-picked people.
- PRs: project active list (already read by 008's store: reused, not read again) + one completed list since the first chosen iteration's start (API-PR-9); waiting lists derived from the active list's reviewers (no `reviewerId` request per person). Draft publication from threads, ≤ 20 per load, session cache (TEAM-6).
- CI: run state only, one project-wide list of PR builds (API-BLD-8; one read per PR, API-BLD-2, breaks SC-002), kept by last commit while no run is pending; "none" never kept.
- Others' implementation start: task activation, else item's (codingStart without commits).
- Attempt key = user store revision + people/teams hash + iterations + refresh count; shared by every view, so two tabs never load twice; a failure waits for one of those to change or Retry.
- Others' rows: 014 density, collapsed at first; folds kept per person in `romeo-azdo.timeline.folds`.
- Days off: Capacity of the current sprint per team read (+ teamdaysoff), hourly; a day off of every team → axis day off (014 working days); else per member. Verified on the test org (free to change) before code, recorded as API-TEAM-19.

## Data

```ts
type Scope = "mine" | "team";
type Person = { id: string; name: string; uniqueName?: string };
type TeamChoice = { id: string; name: string; projectId: string };
type TeamSnapshot = {
  state: "idle" | "loading" | "failed" | "ready";
  error?: string;
  people: PersonWork[]; // user excluded
  loading?: string;
};
type PersonWork = {
  person: Person;
  items: WorkItemAnswer[]; // tasks included
  pullRequests: PullRequestAnswer[];
  ci: Map<number, "succeeded" | "failed" | "running" | "none">;
  waiting: { pr: PullRequestAnswer; publishedAt?: string }[];
};
type DaysOff = { byPerson: Map<string, string[]>; axisDaysOff: string[] }; // ISO dates
```

## Messages

- Settings `romeo-azdo.team.people`, `romeo-azdo.team.teams`. Page → host: `setScope {scope}`, `togglePerson {person}`, `toggleTeam {team}`, `clearPeople`, `openPeople` (members on demand), `retryTeam`, `foldPerson {id}`. Host → page: `model` gains `scope`, `people` (picker), `personSections`, `daysOff`.

## Checks

1. Pick the second identity and a team; scope and choice survive a reload; a hand edit of the setting updates the view.
2. Each section lists exactly the person's items of the chosen iterations (all four processes).
3. Usage report: first Whole team load ≤ 12 `teamView` requests; reopen within the hour: no members read; hidden tab or Mine: none.
4. Second identity reviewer of the user's PR: "your PR" in their WAITING FOR REVIEW.
5. Expand another person's row: its PR phases read once; no Create PR or Checkout.
6. Day off for the second identity in Capacity: striped in their section, OFF in the header, avatar on the axis.
