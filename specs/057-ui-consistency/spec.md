# Feature Specification: One set of controls and styles

**Feature Branch**: `057-ui-consistency`

**Created**: 2026-12-19

**Status**: Draft

**Input**: User description: "New button types, badge styles, colours, text inputs and gaps/paddings keep appearing. Some showed better designs, but the drift hurts the UX and adds technical debt."

## Context

Each feature added its own controls. A survey on 2026-12-19 found:

- 64 files draw a raw `<button>` with their own styles instead of `Button`;
- 11 components build their own text input or select: SearchBox, PeoplePicker, IterationPicker, AddTaskRow, PeriodSelect, PlannerOptions, MoveDialog, CapacitySettings (and ActivityRules), EstimateCard, SharedCapacity, structure/App;
- 10 badge-like components overlap: Badge, MetaBadge, PlanBadge, TeamBadge, ZzBadge, CoverageBadge, SnoozedChip, SprintChip, FilterChip, Marker;
- the CSS holds about 1,670 px values instead of `--space-*` and size tokens, 263 literal font sizes and 49 literal radii (design-system.md, "Gaps").

**Phased (owner, 2026-12-19).** This spec covers the controls and their styling: buttons, badges and chips, text inputs and selects, colours, spacing and type, in every webview (sidebar, Details, Timeline, Capacity planner, Structure, Glossary). The three timeline board families (Timeline; Capacity planner; Teams, People and Phase boards) keep their board internals (axes, rows, bars, cards on the board, lane labels) for a later spec. Their toolbars, headers, options panels and dialogs are in scope.

**Tailwind and baby-ui (owner, 2026-12-19).** The webviews adopt Tailwind so that the controls can come from baby-ui, where it has them. Until now every library check stopped there: baby-ui's components are Tailwind components and the webviews had none (ConfirmDialog, EstimateCard, SharedCapacity READMEs). Tailwind's theme is our tokens, so the components follow the VS Code theme like the rest of the UI.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - One approved catalogue (Priority: P1)

The owner sees, for each family of controls, what exists today side by side and a proposed consolidated set. They approve one set per family. Where baby-ui has the control, the proposal is the baby-ui component on our tokens, with its variants narrowed to the approved ones. The approved set is built once and shown on one Storybook page, "Design system / Catalogue", in dark and light.

**Why this priority**: Every other story needs the approved set. It also keeps the improvements found along the way: a better variant can become the standard instead of being dropped.

**Independent Test**: Open the catalogue page: every approved button, badge, chip, input and select variant is there, in each of its states, in both themes, and matches the approved board.

**Acceptance Scenarios**:

1. **Given** the button family on the canvas, **When** the owner approves a set, **Then** the catalogue shows exactly that set (variants × sizes × states) and nothing else.
2. **Given** a variant that exists in the code but was not approved, **When** the catalogue is built, **Then** that variant is absent, and US3/US4 name the replacement it maps to.

---

### User Story 2 - Drift fails the check (Priority: P1)

A contributor (or a sub-agent) adds a raw `<button>`, a hand-made input, a hex colour, a 10 px gap or an 11.5 px font. `npm run check` fails and names the file, the line and the approved replacement.

**Why this priority**: Without a guard the drift returns after the migration. With one, it stops growing today, before the migration ends.

**Independent Test**: Add a raw `<button>` and a `padding: 10px` to any component: the check fails with both findings. Remove them: it passes.

**Acceptance Scenarios**:

1. **Given** a file not yet migrated, **When** it is listed in the baseline, **Then** the check passes, and it fails as soon as a finding is added to that file beyond its baseline count.
2. **Given** a migrated file, **When** its baseline entry is still there, **Then** the check fails until the entry is removed, so the baseline only shrinks.
3. **Given** a new file, **When** it has any finding, **Then** the check fails (a new file can't be added to the baseline).

---

### User Story 3 - The sidebar uses only the catalogue (Priority: P2)

The Now, Work and PRs tabs, their filters, pickers, search, cards, rows and banners use only approved controls, tokens and spacing. Buttons of the same role look and behave the same everywhere: same height, radius, focus ring, hover and disabled look.

**Why this priority**: The sidebar is the most-used surface.

**Independent Test**: The sidebar files have no baseline entries left, and ui-check on the sidebar stories (300 px, dark and light) reports no mismatch with the catalogue.

**Acceptance Scenarios**:

1. **Given** two icon buttons in different sidebar sections, **When** compared, **Then** they have the same size, hit area, hover, focus ring and tooltip behaviour.
2. **Given** a badge for a count and one for a state, **When** compared, **Then** they are two tones of one badge, with the same height, padding and type.

---

### User Story 4 - The panels use only the catalogue (Priority: P2)

Details, Timeline, Capacity planner, Structure and Glossary: their headers, toolbars, options panels, dialogs and forms use only approved controls. Board internals are out of scope (Context).

**Why this priority**: These panels have the most hand-made inputs and dialog buttons.

**Independent Test**: The in-scope panel files have no baseline entries left, and ui-check on their stories (700 px, both themes) reports no mismatch.

**Acceptance Scenarios**:

1. **Given** the Move and Sync dialogs and the Capacity settings popover, **When** compared, **Then** their text fields, selects and button rows (order, alignment, gap) are the same.
2. **Given** the Timeline and Capacity planner toolbars, **When** compared, **Then** their toggles, segment controls and option buttons are the same components.

---

### User Story 5 - The rule is written down (Priority: P3)

design-system.md and constitution IX say that the catalogue is the only source of controls, that a new variant needs a `[UI:variant]` approval and is added to the catalogue in the same change, and that ui-check reports a piece that is not in the catalogue.

**Why this priority**: The check catches code. The rule catches design: a new variant is a decision, not a side effect.

**Independent Test**: Give ui-check a story with a hand-styled button: it reports it as off-catalogue.

**Acceptance Scenarios**:

1. **Given** a spec that needs a new button look, **When** planned, **Then** its plan carries a `[UI:variant]` task and a catalogue update.

---

### Edge Cases

- A value computed at runtime (a width, a position, a team or process colour) stays inline or a CSS variable and is never a finding.
- Board internals in the board files (axis ticks, bar heights, lane geometry) stay in the baseline until the board spec.
- A value between two scale steps (3, 5, 7, 10, 22 px) goes to the nearest step, unless the canvas round approves a new token.
- A raw `<input type="checkbox">`, `<input type="range">` or a drag handle that no catalogue item covers stays as a finding until the catalogue includes one (FR-003).
- A third-party component's own markup (library internals) is not checked; its use in our code is.
- High-contrast rules already in the code may be removed while migrating, never added (design-system.md, Themes).
- A baby-ui part that injects a `<style>` element or loads a font or image from the web breaks the webview's policy. It is not used, and the fallback order of FR-006 applies.

## Requirements _(mandatory)_

### Functional Requirements

**Foundation**

- **FR-018**: Tailwind (v4, as baby-ui needs it) is part of every webview build and of Storybook. Adding it changes no screen: CSS Modules keep winning over Tailwind's base styles, and the stories look the same before and after. It produces one stylesheet per page, served from the extension like today's CSS (the webview's style policy is unchanged), and it adds no request at runtime.
- **FR-019**: Tailwind's theme is our tokens. Colours, spacing, radii, type, shadows and motion map to `design/tokens.ts`. Tailwind's default colour palette is switched off, so `bg-red-500` generates nothing. The size names baby-ui uses (spacing steps, `text-*`, `rounded-*`) keep their names and take our token values. The colour names baby-ui reads (background, foreground, primary, field, border, success, warning, destructive, info…) are set from our tokens for dark and light. They follow the VS Code theme, with no separate `.dark` switch.
- **FR-020**: Today's CSS Modules stay. This spec moves their values to tokens (FR-005) and their controls to the catalogue. Rewriting them as utility classes is not in scope. New layout code may use either, on the same tokens.
- **FR-021**: Reduced motion is not a requirement (owner, 2026-12-19). Reduced-motion handling that a component already has, ours or baby-ui's, stays as it is. No work adds it, tests it or migrates it.

**Catalogue**

- **FR-001**: Each family gets one canvas round before its code (`[UI:variant]`, ui-designer, dark board): buttons; badges and chips; text inputs, selects and other form controls; spacing and type. Each board shows the variants in use today (with where they are used) next to the proposed set. The owner approves each board explicitly.
- **FR-002**: The button family is one `Button` component. Its variants, sizes and states are the approved ones. One height per size, a shared focus ring, hover, pressed, disabled and busy looks. Toggle and segment controls are part of this family.
- **FR-003**: The form family covers what the 11 components need: a text field (with search and number forms), a select, and the checkbox, radio or switch the forms use. Each has a label, a hint, and error and disabled states, and the same height as a button of its size.
- **FR-004**: The badge family is one `Badge` with approved tones and sizes, and one `Chip` for removable or clickable values (filters, sprints, teams). The ten badge-like components become tones, or thin wrappers that pass a tone and content and have no styles of their own.
- **FR-005**: Spacing and type: every gap, padding and margin uses `--space-*` (plus semantic tokens if the round approves them: panel padding, section gap, row gap); every font uses the `TYPE` scale; every radius uses `--radius-*`; every colour is a token or a `color-mix` of tokens. Sizes use `--overlay`, `--dialog`, `--sheet`, `--menu-min`, `--bar-h` and `--measure`; skeleton placeholders and hairline offsets carry `style-ok`.
- **FR-006**: Each control comes from baby-ui when baby-ui has it, installed as source with its CLI and styled only through its variants, sizes and `className`, never forked. Unused variants are left out of the install or narrowed in our wrapper's props, not edited out of the component. The fallbacks, in order, are shadcn, then spectrum-ui, then our own component on the same Tailwind theme. A control of our own says why in its README.
- **FR-007**: A Storybook page "Design system / Catalogue" shows every approved variant × size × state of each family, in dark and light, at 300 px and 700 px. It is the reference for US3, US4 and ui-check.

**Guardrails**

- **FR-008**: `npm run check` includes a style check that reports, per file and line: a raw `<button>`, `<input>`, `<select>` or `<textarea>` in a component outside the catalogue's own files; in CSS, a length other than the allowed literals (design-system.md: `0`, `1px`, percentages, runtime values), a hex, `rgb()` or `hsl()` colour, a literal font size or line height, a literal radius; in class names, a Tailwind arbitrary value (`p-[10px]`, `bg-[#fff]`, `text-[11.5px]`) and a spacing step off our scale. Files that baby-ui installs are checked only for arbitrary colours, so its own geometry stays untouched (FR-006).
- **FR-009**: Each finding names its approved replacement (the component, or the nearest token).
- **FR-010**: A committed baseline lists the known findings per file with a count. The check fails when a file exceeds its count, when a file that is not in the baseline has findings, and when a count is higher than the file's real number (the baseline must be lowered in the same change). Nothing adds to the baseline except the first run of this spec.
- **FR-011**: The check runs in seconds on the whole repo, needs no network and no browser, and is part of `npm run lint` or a `check:*` script in `npm run check`.

**Migration**

- **FR-012**: All sidebar webview code (US3) ends with no baseline entries.
- **FR-013**: All in-scope panel code (US4) ends with no baseline entries. Board-internal files keep theirs, listed in the plan, for the board spec.
- **FR-014**: The migration changes no behaviour: the same actions, keyboard paths, tooltips, accessible names and test ids. Existing tests pass unchanged, apart from selectors of removed components.
- **FR-015**: Removed variants and components are deleted with their stories. Each catalogue component keeps its stories for every state (constitution IX).

**Process**

- **FR-016**: design-system.md replaces "Approved reference components" for these families with a link to the catalogue, removes the "Gaps" items this spec closes, states the rule of US5, and describes the Tailwind theme and the baby-ui rule (FR-006, FR-019, FR-020). docs/architecture.md names Tailwind and baby-ui in the webview stack. Constitution IX gains one bullet: controls come only from the catalogue; a new variant is approved and added to it first.
- **FR-017**: The ui-check agent compares stories with the catalogue and reports a control that matches no catalogue variant.

### Key Entities

- **Catalogue**: the approved families, each with variants, sizes and states; the code components and the Storybook page that show them.
- **Baseline**: per file, the number of findings allowed until the file is migrated; only shrinks.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Every control baby-ui offers comes from baby-ui. One button component, one badge, one chip and one set of form controls. The ten badge-like and eleven input-owning components have no control styles of their own.
- **SC-002**: The baseline holds only board-internal files. Sidebar and in-scope panel files have zero findings.
- **SC-003**: Raw controls outside the catalogue: from 64 + 11 files to 0. Literal font sizes and radii in in-scope CSS: 0.
- **SC-004**: A new hard-coded control or value fails `npm run check` in 100 % of cases covered by FR-008.
- **SC-005**: ui-check of every sidebar and panel story set reports no off-catalogue control, in dark and light.

## Assumptions

- No Azure DevOps request is added or removed (constitution IV: cost zero).
- New dependencies: Tailwind and its Vite plugin, and the packages baby-ui components need (`tailwind-variants`, `tailwind-merge`, `clsx`, `@base-ui/react` for popups). Each one goes into the third-party notices.
- Visible changes are expected where a screen used a variant that was not approved. The canvas rounds are where the owner sees and accepts them. No further approval per screen.
- Storybook stories and ui-check are the visual reference after the rounds (constitution VIII). Boards are frozen once approved.
- The timeline board spec will reuse this catalogue and guard: it starts by emptying the remaining baseline.
