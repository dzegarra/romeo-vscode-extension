# Implementation Plan: One set of controls and styles

**Branch**: `057-ui-consistency` | **Date**: 2026-12-19 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/057-ui-consistency/spec.md`

## Summary

Four canvas rounds (buttons, badges and chips, form controls, spacing and type) fix one approved set per family (FR-001). First, Tailwind v4 joins the webview and Storybook builds, with a theme that is our tokens (FR-018, FR-019), and baby-ui's CLI is set up. The approved set comes from baby-ui where it has the control: Button, Toggle Group, Badge, Input, Search Input, Number Input, Select, Checkbox, Switch, Field. These are installed as source in `src/webview/components/ui/`. Our `Button`, `Badge`, `Chip` and form components become thin wrappers that narrow them to the approved variants. Everything is shown on one Storybook catalogue page (FR-007). A Node script `scripts/check-styles.mjs` finds raw controls in TSX and literal values in CSS, compares them with a committed baseline that only shrinks, and runs in `npm run check` (FR-008–FR-011). It lands first, with today's findings as its baseline, so drift stops while the migration runs. The migration then empties the baseline surface by surface: shared components, sidebar, then panels. Board-internal files keep their entries for the board spec (FR-013).

## Technical Context

**Primary Dependencies**: new: `tailwindcss` and `@tailwindcss/vite` (v4), `tailwind-variants`, `tailwind-merge`, `clsx`, and `@base-ui/react` (Select and other popups), all pulled in by baby-ui (registry items checked 2026-12-19), plus `@baby-ui/cli` run through npx. No `motion/react`: baby-ui's base components animate with CSS variables.

**Performance Goals**: no Azure DevOps request (cost 0, constitution IV). The style check runs in under 5 s on the repo.

**Scale/Scope**: about 130 component folders, 64 files with raw `<button>`, 11 with own inputs, about 1,670 px, 263 font and 49 radius literals.

## Constitution Check

- I–VII: no process names, no requests, no writes, no secrets. ✅
- VIII Specs first: catalogue stories become the reference. Boards are frozen once approved. ✅
- IX Design tokens only: Tailwind's theme is the tokens and has no default palette, and the guard rejects arbitrary values. ✅
- IX UI: four `[UI:variant]` rounds, each a blocking design task (table below). The amendment to IX is FR-016 (a one-bullet amendment, version 1.6.0). ✅

## Project Structure

Paths the owner may not expect: baby-ui's source goes to `src/webview/components/ui/<name>/` and `src/webview/lib/` (its aliases), and the `@/` alias points at `src/webview/`.

```text
components.json                # baby-ui CLI config: aliases @/components/ui, @/lib; css src/webview/tailwind.css (keeps the @aceternity registry)
tsconfig*.json, vite.config.mts, .storybook/main.ts   # "@/*" → src/webview/*; @tailwindcss/vite plugin
src/webview/
├── tailwind.css               # NEW: @import "tailwindcss"; @theme from our tokens; baby-ui colour names → our tokens; imported by every page.css and Storybook preview
├── lib/                       # NEW (baby-ui): cn.ts, control.ts, anchor.ts…
└── components/ui/             # NEW (baby-ui source, not edited): button, toggle-group, badge, input, search-input, number-input, select, checkbox, switch, field…
design/tokens.ts, design/scripts/  # tailwindThemeCss() emits src/webview/tailwind-theme.css (the @theme block) so tokens stay one source
scripts/
├── check-styles.mjs           # NEW: the guard (FR-008–FR-011), with a --write-baseline flag used once
└── check-styles.test.ts       # NEW: findings, baseline rules, allowed literals
design/
├── tokens.ts                  # semantic spacing tokens if the spacing round approves them
└── style-baseline.json        # NEW: { "<file>": { "<rule>": count } }, sorted, only shrinks
src/webview/components/
├── Button/                    # wrapper over ui/button (+ ui/toggle-group for segments): our approved variant names → baby-ui variant/size (FR-002); its CSS module goes
├── Badge/                     # wrapper over ui/badge, approved tones (FR-004); its CSS module goes
├── Chip/                      # NEW: wrapper over ui/badge + a remove ui/button, or our own if the round needs more (FR-004)
├── TextField/ Select/ …       # NEW wrappers over ui/input, search-input, number-input, select, checkbox, switch, field (FR-003)
├── Catalogue.stories.tsx      # NEW: "Design system / Catalogue" (FR-007)
├── MetaBadge/ PlanBadge/ ZzBadge/ CoverageBadge/ SnoozedChip/ TeamBadge/ SprintChip/ FilterChip/ Marker/
│                              # become tones or thin wrappers, or are deleted (FR-004, FR-015)
└── <every component with a finding>   # migrated
src/webview/{myWork,details,timeline,planner,structure,glossary,popover}/   # page code migrated
docs/design-system.md          # catalogue link, rule, closed Gaps, Tailwind theme and baby-ui rule (FR-016)
docs/architecture.md           # Styling row and the library paragraph: Tailwind + baby-ui (FR-016)
.specify/memory/constitution.md  # IX bullet (FR-016)
.claude/agents/ui-check.md     # off-catalogue finding (FR-017)
package.json                   # "check:styles" in "check"
```

**Structure Decision**: The wrappers keep our component names and prop vocabulary, so the ~130 callers change only where a variant was not approved. The wrappers are also where the narrowing happens, because baby-ui's source is not edited (FR-006). The guard is a Node script, like `check-settings-doc` and `check-package`, not an oxlint rule. It checks CSS as well as TSX and needs one per-file baseline for both. oxlint 1.97 has no stable custom-rule API for CSS.

**UI** (one dark board per family, 700 px plus a 300 px strip where the sidebar uses the family; approved before code):

| Component / screen | Path    | Reference                                                                                                                                 | States                                                                                       |
| ------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Button family      | variant | baby-ui Button + Toggle Group on our tokens, beside today's `Button` and raw buttons (inventory); board "Catalogue · Buttons"             | default, hover, focus, pressed/on, disabled, busy; per size; toggle and segment              |
| Badge and Chip     | variant | baby-ui Badge on our tokens, beside the ten badge-likes; board "Catalogue · Badges"                                                       | each tone; with icon; count; removable; clickable; disabled                                  |
| Form controls      | variant | baby-ui Input, Search Input, Number Input, Select, Checkbox, Switch, Field on our tokens, beside the 11 inputs; board "Catalogue · Forms" | empty, filled, focus, error + hint, disabled, read-only; select open; checkbox/switch on/off |
| Spacing and type   | variant | the token scale + measured gaps of the main surfaces; board "Catalogue · Spacing and type"                                                | panel padding, section gap, row gap, dialog button row; every TYPE step in use               |
| Catalogue page     | new     | the four approved boards                                                                                                                  | every approved variant × size × state, dark and light, 300 and 700 px                        |

## Decisions

- **Tailwind setup**: v4 with `@tailwindcss/vite` in the webview build and Storybook. `tailwind.css` is imported first in each `page.css` (and in the Storybook preview), so the output stays one stylesheet per page under today's `style-src` (FR-018). The tokens generator emits the `@theme` block: `--color-*: initial`, then our colours; `--spacing: 4px` (Tailwind's 0.5/1/1.5/2/3/4/6 steps are exactly our 2–24 px scale); `--text-*`, `--radius-*`, `--shadow-*` from `TYPE` and our radii and shadows. baby-ui's colour names (`--background`, `--foreground`, `--primary`, `--field*`, `--border*`, `--success`, `--warning`, `--destructive`, `--info`, `--surface`…) are set in `:root` from our tokens. They already follow the VS Code theme, so neither dark nor light needs a `.dark` class. Rejected Tailwind v3 with a JS config: baby-ui is v4-only.
- **Preflight**: not imported. With it, 529 of the 2,916 story shots (1,458 stories, dark and light) changed: the html line height, box-sizing, block icons, form-control fonts and padding, list and heading margins. `tailwind.css` imports Tailwind's theme and utilities layers only, and puts the resets baby-ui is written for (box-sizing, margin, padding, border, control fonts) on `[data-slot]` parts and their children in `@layer base`. Our CSS Modules are unlayered and win over everything.
- **baby-ui source**: installed with `npx @baby-ui/cli add <slugs>` and committed untouched. The CLI's aliases put it under `components/ui`. Updating it means re-running the CLI. Each wrapper's README names the baby-ui slug. Any part that injects a `<style>` element (checked with the CSP test, `csp.test.ts`, and a story in the webview CSP) is replaced, by the fallback order (FR-006).
- **Third-party notices**: the new packages go through `check:notices` like any dependency.

- **Inventory before the rounds**: a sub-agent lists, per family, each distinct look in use (file, a story or screen where it shows, its size, padding, radius, type, colours). The ui-designer draws from that list. Drawing from memory would miss variants.
- **Baseline ratchet** (FR-010): `--write-baseline` runs once in the guard task. After that, the script only lowers counts. CI fails on an increase, on a new file with findings, and on a stale count (higher than real). Rejected migrating everything before guarding: the drift would grow during the migration.
- **TSX rule**: a JSX `<button`, `<input`, `<select>`, `<textarea` in `src/webview/**/*.tsx`, outside the catalogue component folders and `*.stories.tsx`. A regex on the source is enough, with no parser. A drag handle or a `role="button"` div is not a finding.
- **Class rules** (TSX, outside `components/ui/`): Tailwind arbitrary values (`-[` followed by a length, colour or `var(` that isn't a token), spacing steps other than 0, 0.5, 1, 1.5, 2, 3, 4, 6, and `style={{…}}` literal lengths (runtime values pass through a variable, as today). In `components/ui/`, only arbitrary colours are checked.
- **CSS rules** (`src/webview/**/*.css`, not `tokens.css` or `tailwind.css`): lengths other than `0`, `1px`, `%`, `fr`, `em` in `letter-spacing`, and values inside `calc()` that only combine `var()` tokens; colours as hex, `rgb[a]()` or `hsl[a]()`; `font`/`font-size`/`line-height` literals; `border-radius` literals. A line ending `/* style-ok: <reason> */` is allowed, and the script counts these so the review sees them. They are for runtime-like constants only, such as a CSS grid template from the model.
- **Replacement hint** (FR-009): the nearest `--space-*`, `--radius-*` or `TYPE` step from `design/tokens.ts`, or the catalogue component for a raw control.
- **Badge-likes**: each one becomes a `Badge` tone or a wrapper with no CSS module. The Badge round decides which. `Marker` and `StateMarker` stay if the round keeps them as a separate family (they are state glyphs, not pills).
- **Off-scale values** (3, 5, 7, 10, 22 px): snap to the nearest step unless the spacing round approves a token. A 3 px gap in `TrackBars` and `MiniTrack` is board-internal and stays in the baseline.
- **Board-internal files**: TimelineAxis, TimelineRow, TimelineChildRows, TimelineSection, TimelineCorner, PlannerAxis, PlannerBoard, PlannerCells, PlanCard, PlanCardItem, LaneLabel, TeamsBoard, PeopleBoard, PhaseTimeline, ArrowLayer, DragLayer, LinkDragLayer, DaysOffLayer, StateBar, TrackBars, MiniTrack, PersonSection, ReleaseStrip, BranchLane (strict lane geometry). Their raw controls (fold buttons, menus) are still migrated. Only the layout and geometry findings stay.
- **No behaviour change** (FR-014): the migration keeps `aria-*`, `title`, `data-testid` and handlers. Tests change only for selectors of deleted components.
- **Order**: Tailwind and baby-ui foundation (no visible change), then guard, then inventory and the four rounds (owner approval), then the catalogue components and page, then the shared components, then the sidebar, then the panels, then the docs, constitution and ui-check. Rounds can run while the guard is built.

## Checks

1. Storybook and the built webviews look the same right after the foundation (story screenshots before and after match), and no CSP error shows in the webview developer tools.
2. `npm run check` passes. Adding `<button>` and `padding: 10px` to a sidebar component makes it fail with both findings and their replacements.
3. `design/style-baseline.json` lists only board-internal files (SC-002).
4. Storybook "Design system / Catalogue" matches the four approved boards, in dark and light.
5. ui-check on sidebar (300 px) and panel (700 px) stories, both themes: no off-catalogue control.
6. In the Extension Development Host, the sidebar, Details, Timeline, Capacity planner and Structure behave as before: keyboard, tooltips, dialogs.
