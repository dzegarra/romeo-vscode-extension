# Design system reference

Read this before writing any UI (constitution IX). It is short on purpose: the details are in the linked files.

## Tokens

- Source: [design/tokens.ts](../design/tokens.ts). The generated CSS is `src/webview/tokens.css` (never edit it). The brand book is [design/system/README.md](../design/system/README.md).
- **Colours**: `--bg`, `--fg`, `--fg-muted`, `--fg-subtle`, `--accent`, `--accent-fg`, `--accent-soft`, `--accent-line`, `--ring`, `--link`, `--warning`, `--warning-fg`, `--warning-soft`, `--danger`, `--success`, `--success-fg`, `--success-soft`, `--info-soft`, `--raised`, `--raised-hover`, `--sunken`, `--hairline`, `--hairline-strong`, `--track`, `--outline`. Each one reads a VS Code theme variable or mixes two of them, so it follows every dark or light theme.
- **Amber text**: `--warning-fg` is the amber for text and glyphs on the page background (dark: the same as `--warning`; light: `#8a6200`, 4.5:1). Fills and marks keep `--warning`. Used by the timeline's "your move" next step.
- **Spacing**: `--space-0.5`, `-1`, `-1.5`, `-2`, `-3`, `-4`, `-6` (2, 4, 6, 8, 12, 16, 24 px). **Sizes**: `--row` and `--control` (28 px); `--ring-width` (1.5 px: the avatar's separation line and photo ring).
- **Radii**: `--radius-xs` (chips), `-sm` (buttons, rows), `-md` (cards), `-lg` (banners), `-full` (avatars, pills).
- **Shadows**: `--shadow-card`, `--shadow-hover`, `--shadow-pop`.
- **Themes**: dark and light only (decided 2026-11-26). High contrast is not supported: designs, stories, ui-check and screenshots use dark and light, and new components add no high-contrast rules. The high-contrast rules already in the code stay until they are removed.
- **Type**: the `TYPE` scale in `design/tokens.ts`: group, title, body, meta, caption, heading, id. It is not yet emitted as CSS variables (see Gaps), so use exactly these values.
- **Allowed literals**: `0`, `1px` hairlines, percentages, and values computed at runtime (a width, a position, a colour from the process) set inline or passed as a CSS variable.

## The three paths

Every UI task in a plan and in tasks.md carries one of these paths.

| Path           | When                                                                                                           | Reference                                                                                             | Who                                                                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `[UI:new]`     | A new component, pattern, screen or layout with no good reference                                              | The approved board on the Sprint sidebar canvas                                                       | Opus designs it with `/ui-design` and the owner approves it once. Sonnet then implements it and does not reinterpret it.                      |
| `[UI:port]`    | A component of the old project that already looks good (see below)                                             | Its rendered look: a screenshot of the old project or its old design board, kept **outside** the repo | Opus redraws it on the canvas with tokens, generalizing what only fit the old requirements; the owner approves it. Sonnet then implements it. |
| `[UI:variant]` | A new size, state or colour of an approved component, a small tweak, or a component built from approved pieces | The approved component's stories                                                                      | Opus draws the change on the canvas next to the approved component; the owner approves it. Sonnet then implements it.                         |

If an old component looks bad or is too tied to the old requirements, it takes the new-design path.

**No UI code before approval.** Whatever the path, the designs are drafted on the canvas during planning and the owner approves them explicitly. No UI is implemented until that approval is given.

**Every UI task:**

1. Load the `frontend-design` skill and read this file.
2. Name the reference in the task.
3. Use tokens only.
4. Write stories for every relevant state (loading, empty, error, disabled), using generic data.
5. Run the `ui-check` agent. It renders the stories, screenshots them and compares them with the reference and this file. Fix what it reports before showing the result.

The owner's review in Storybook is a quick fidelity check, not a second design review. Once built, the code is the source of truth, and the canvas is not updated to follow it.

## Approved reference components

All in `src/webview/components/<Name>/`, with the Storybook group of their stories.

| Component         | Story group | What it is                                                                         | Status                                                                             |
| ----------------- | ----------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Avatar            | Primitives  | A person as initials on a colour taken from their name; a photo covers them        | approved                                                                           |
| Badge             | Primitives  | A small pill for a status or a count                                               | approved                                                                           |
| Button            | Primitives  | Primary, secondary, ghost, link, mini and icon buttons (the icon has a busy state) | approved                                                                           |
| Progress          | Primitives  | A 4 px done / in-progress / rest bar                                               | approved                                                                           |
| Tooltip           | Primitives  | The tooltip bubble                                                                 | approved                                                                           |
| SidebarTabs       | Layout      | The Now, Work and PRs tabs                                                         | approved                                                                           |
| SidebarView       | Layout      | The page of a sidebar webview                                                      | approved                                                                           |
| SprintTree        | Layout      | The sidebar list as one ARIA tree                                                  | approved                                                                           |
| DensityToggle     | Controls    | Compact cards on or off                                                            | approved                                                                           |
| ScopeToggle       | Controls    | Mine / Whole team                                                                  | approved                                                                           |
| PeopleButton      | Controls    | "People N" button that opens the picker                                            | approved                                                                           |
| PeoplePicker      | Controls    | Filter, Teams and People lists, Clear                                              | approved                                                                           |
| FilterChip        | Controls    | One value of a filter                                                              | approved                                                                           |
| FilterPanel       | Controls    | The funnel button and its filters                                                  | approved                                                                           |
| RefreshButton     | Controls    | Refresh with a busy state: the arrows turn while a load runs                       | approved                                                                           |
| SearchBox         | Controls    | The search of the Work tab                                                         | approved                                                                           |
| Breadcrumb        | Rows        | The parents of an item                                                             | approved                                                                           |
| CleanRow          | Rows        | The branches that can be deleted                                                   | approved                                                                           |
| ClosedRow         | Rows        | "3 closed": the fold for finished work                                             | approved                                                                           |
| NeedsYouQueue     | Rows        | The Now tab's queue                                                                | approved                                                                           |
| SprintGroup       | Rows        | A sprint: header, status sections, closed row                                      | approved                                                                           |
| SprintGroupHeader | Rows        | Name, days left, progress, dates, teams                                            | approved                                                                           |
| SprintStrip       | Rows        | The sprint above the tabs                                                          | approved                                                                           |
| PersonSection     | Rows        | A person's section in the whole-team timeline: header, rail, summary, OFF          | approved                                                                           |
| DaysOffLayer      | Rows        | The days-off hatch over rows (exported by TimelineAxis; the pointer goes through)  | approved                                                                           |
| StatusSection     | Rows        | The cards of one state category                                                    | approved                                                                           |
| TaskRow           | Rows        | A task inside its card                                                             | approved                                                                           |
| **Track**         | Rows        | The stations of a work item's work                                                 | **needs redesign** (`[UI:new]`). Not a reference until its new design is approved. |
| PullRequestCard   | Cards       | A pull request card                                                                | approved                                                                           |
| WorkItemCard      | Cards       | A work item card                                                                   | approved                                                                           |
| Marker            | Markers     | A chip for something the user must know                                            | approved                                                                           |
| StateMarker       | Markers     | The state ring, filled by category                                                 | approved                                                                           |
| RefBadge          | Markers     | The id of a work item or PR: icon + id                                             | approved                                                                           |
| TypeMarker        | Markers     | The type tile                                                                      | approved                                                                           |
| WaitingTooltip    | Markers     | What a waiting card waits for                                                      | approved                                                                           |
| Banner            | Feedback    | Throttled or out-of-date data                                                      | approved                                                                           |
| ViewState         | Feedback    | Loading, connection states, no team, no sprint                                     | approved                                                                           |

## Old project (port source)

The old project, `vscode-azdo-workitems`, is a private personal project. Its components are in `src/webview-shared/components/` (CSS modules, with stories) and `src/views/*/webview/` (global CSS in `media/`, no stories; porting one means rewriting its styles as a CSS module on our tokens and writing its stories). Its design board is the owner's private canvas.

| Class                   | Components                                                                                                                                                                                                                                                                                        | Why                                                                                                                                                                                                                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Port as-is**          | ActivityLog, RichText, IdChip, Segment, ToolButton, Skeleton, Header, Footer, NowLine, TimeAxis, RunTimeBar, RunTimesChart, CheckoutButton, TasksHeader, DescriptionBox, HistoryCard, PeopleButton, PeoplePicker, OptionsPanel, YouPill, MoreButton, OpenPrActions, WorkItemActions               | Generic. Only their values need mapping to tokens. Check ToolButton against `Button`, Skeleton against `ViewState`, OptionsPanel against `FilterPanel`, YouPill against `NeedsYouQueue` first.                                                                                                           |
| **Port and generalize** | Popover (hover card), SprintSwitch, SprintTeams, TeamBadge, ColumnHeader, EffortSwitch, StateButton, BranchRows, AcceptanceCriteria, details Main; the timeline parts (Body, Label, Legend, Sections, WorkItemRow, ChildRows, Axis, Bar, Mark, Action, Skeletons, PRSideInfo, WiSideInfo, PrLane) | Good looks, but each one hardcodes something: state names, "Sprint N" naming, a fixed team list, fixed stations, a custom effort field, a derived state, a field Basic lacks, or the "Task" type and "final states". Each of these must come from the process or team metadata instead (constitution I). |
| **Redesign**            | Board view (BoardBody, BoardHeader, Drawer, SidePanel), StateSelector, WorkItemHeader, Side, RecapPage                                                                                                                                                                                            | Built on one team's process: fixed stations, PBI/Bug filters, one team's transition rules, VSTS-specific fields. The sprint wrap-up idea is generic; its content is not.                                                                                                                                 |
| **Don't bring over**    | MiniTrack, TrackBars, TrackSteps, TrackStrip, TrackSection                                                                                                                                                                                                                                        | Their code assumes fixed stations. Their look is visual input for the Track redesign.                                                                                                                                                                                                                    |
|                         | RefBadge, TypeTag, WorkId                                                                                                                                                                                                                                                                         | Hardcoded Epic, Feature, PBI and Bug. `TypeMarker` and `StateMarker` cover them.                                                                                                                                                                                                                         |
|                         | DevelopStatus, DevelopRun\*, DevelopPerson, MergeBadges, DevelopRow, BranchSideInfo                                                                                                                                                                                                               | One team's `develop` pipeline and coverage thresholds. Possible later only as an opt-in feature.                                                                                                                                                                                                         |
|                         | Release planner (about 40 components), Skills editor                                                                                                                                                                                                                                              | Epic → Feature → PBI hierarchy, FE/BE pools, release naming, custom effort fields, one team's skills.                                                                                                                                                                                                    |
|                         | Avatar, Marker, ProgressBar, Icon, FoldedDone, LayoutToggle, Tabs, Banners, SprintTitle, Fold, motion, HoverPopover, WorkItemCard (+ TasksBar, TasksLine), WorkCard, PullRequestCard, NowTab, WorkTab, Filters, SidebarCards, PrPanels, RepositoryNotDetected, SignInRequired                     | Already rebuilt here.                                                                                                                                                                                                                                                                                    |
|                         | MetaBadge, CoverageBadge, ZzBadge, LinkButton                                                                                                                                                                                                                                                     | Not ports. They become variants of `Badge` or `Button` when needed.                                                                                                                                                                                                                                      |

**Open-source hygiene for ports.** The old project has no secrets, but it is full of company and personal data. A port never carries over any of these:

- the old brand (its publisher, display name, setting prefix and theme class);
- real organization, project, repository, team, release or sprint names, and internal URLs;
- e-mail addresses or names of real people;
- real ids (GUIDs, work item numbers, ticket references);
- internal pipeline or artifact names;
- one team's defaults (work item types, state lists, tags, branch names, custom fields).

Old screenshots are used as references from outside the repo and are never committed. Ported stories use generic data only ("You", "User 2", example-org), as `design/data.ts` does.

## Gaps (follow-up work)

- Typography is not tokenized. About 50 `font:` shorthands are written as literals, some off the scale (11.5 px, 9 px). The type scale should be emitted as CSS variables from `TYPE`, and the components moved to them.
- About 110 spacing values on the 4 px scale are written as px instead of `--space-*`, and about 45 are off the scale (3, 5, 7, 10, 22 px). The most are in WorkItemCard, PullRequestCard, NeedsYouQueue, ViewState and FilterPanel.
- 013 follow-up: `ActionBar.module.css` still has 012 literals (24 px heights, a 200 px min-width, 12.5 px fonts).
- Literal colours: `Avatar` (`#fff`) and `Button` (an inset `rgba` highlight). Literal radii: `Track`, `FilterChip`, `ViewState`. Literal skeleton heights in `ViewState`.
