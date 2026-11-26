# Boards UI

The design system of the extension's webviews. Calm, precise and quick to scan, while it **follows the user's VS Code theme**: the colours of any light or dark theme (high contrast is not supported), with our own shapes, depth, type and motion on top. It is built from the extension's specs: what a view must show (specs 002 to 006) decides the components.

**One copy of each component.** Every component here is the extension's own React component, built into this system's bundle. The previews and the design canvas mount that bundle, so what you see is what ships. A change to a component is made in the extension's code and both this system and the canvas are republished together.

## Content fundamentals

- **The process speaks, not the extension.** Type and state names, colours and icons come from the project's process metadata. Nothing here says "Story" or "Done" by itself: Scrum shows "Product Backlog Item" and "Committed", an inherited process its own "In Review".
- **Say what happened and what to do.** "You're offline", "Choose a project", "Your access token was refused", each with the button that fixes it. No apologies.
- **Short and plain.** Sentence case. An ellipsis means the action asks for more ("Choose teams…").
- **People.** The signed-in user is "You" and has no avatar on their own cards or tasks (it is their list). Others show as an avatar with initials and their display name. Never an e-mail. Examples use placeholders ("User 2").
- **Numbers.** Ids are `#24` in the mono face. Dates are short ("9–20 Nov"). "5 days left" counts the team's working days.

## Visual foundations

- **Theme first.** Base colours read one VS Code variable each. Layers (card surface, hover, hairlines, soft tints) are `color-mix(in oklab, …)` of two base colours, so a card is always a little lighter than the sidebar in dark themes and a little darker in light ones, whatever the theme. The hex values in this system are the default themes, for previews only.
- **Depth, quietly.** Cards are `raised` with a `hairline` border, `radius-md` and `shadow-card`; under the pointer they lift (`raised-hover`, `hairline-strong`, `shadow-hover`) with a soft accent spotlight. Nothing else floats except tooltips (`shadow-pop`).
- **Type.** Inter at 13 px for titles (500) and body (400), 12 px meta, 11 px captions (500); JetBrains Mono 11 px for ids. Slight negative tracking on 13 px and up.
- **Status at a glance.** A ring that fills by category: dashed (not started), half (in progress), most (resolved), full with a check (done), full with a cross (removed), dotted with a question mark (state no longer in the process). It takes the state colour of the process; the state name is next to it or in the meta line. Inside a sprint, cards are grouped by category under quiet section headers.
- **Type tiles.** A 16 px rounded tile with the type icon in the type colour on an 18% tint of it.
- **Accent, rarely.** The theme's button colour marks the selected card (soft fill, `accent-line` border, a 3 px glow), the primary button, the days-left badge and the 6 px "changed since you last looked" dot.
- **High contrast** is not supported (dark and light only). The rules already in the code (mixes collapse to the background, borders become `outline`, no shadows) stay until removed; new components add none.

### Base colours

| Token | VS Code variable | Use |
| ----- | ---------------- | --- |
{{BASE_ROWS}}

### Layers

| Token | Mix | High contrast | Use |
| ----- | --- | ------------- | --- |
{{LAYER_ROWS}}

### Spacing, shape, elevation

4 px grid: 2, 4, 6, 8, 12, 16, 24. Rows and buttons 28 px. Corners: chips 4, buttons and rows 6, cards 8, banners 12, avatars and pills round. Shadows: `shadow-card` at rest, `shadow-hover` on hover, `shadow-pop` for tooltips; none in high contrast.

## Motion and effects

- 120–180 ms, ease `cubic-bezier(.2,.8,.2,1)`; with reduced motion nothing moves.
- **Motion with meaning**, only when a refresh changes something: a changed card flashes the accent tint once (600 ms) and its changed dot pops in; a card that leaves the sprint fades and slides 8 px right before the list closes the gap; a new card fades in from 4 px above. A re-posted model with nothing new never animates.
- **Spotlight**: a 220 px radial tint of the accent follows the pointer over a card. **Selection glow**: a 3 px accent halo.
- Groups, sections and task lists fold with a height and opacity transition; the sprint progress bar grows to its value once. Loading cards shimmer; the throttled banner's bottom line runs down to the retry time.

## Iconography

- Lucide 24 px stroke icons at 2 px stroke, drawn 12–16 px (`lucide-react`, bundled).
- Type icons follow the process icon id (`icon_book`, `icon_insect`…) through one table; unknown ids draw a filled circle.
- Glyphs: `clock` waiting (also a small badge on the status ring), `copy` duplicates, `eye-off` on no sprint board, `git-pull-request` development links, `timer` throttled, `cloud-off` stale and offline, `users` teams, `calendar` dates, `external-link` and `link` for the card's quick actions, a three-bar chart for effort.
- An icon-only button has an `aria-label` and a tooltip with the same words; decorative icons are `aria-hidden`.

## Behaviour

- **One tab stop.** The list is an ARIA `tree`: sprint groups (level 1), status sections and the closed row (level 2), cards (level 3), task rows (level 4), with a roving `tabindex`.
- **Keys**: ↑/↓ previous/next row; → unfold or enter; ← fold or go to the parent; Home/End; Enter opens the item in the browser; Space folds; Shift+F10 or the context menu key opens VS Code's context menu for the row (Copy id, Copy link).
- **States of a row**: hover (lift, spotlight, quick actions), selected (accent soft fill, border and glow), keyboard focus (2 px `ring`).
- **Names** read as a sentence: "Product Backlog Item 24, Pay with a saved card, Committed"; chips are the description. Banners are `role="status"`, error states `role="alert"`, loading `aria-busy`.

## Components

Primitives: `Button`, `Badge`, `Avatar`, `Tooltip`, `Progress`. Layout: `SidebarView`, `SprintTree`. Phase one: `SprintGroup`, `SprintGroupHeader`, `StatusSection`, `WorkItemCard`, `TaskRow`, `ClosedRow`, `TypeMarker`, `StateMarker`, `Marker`, `WaitingTooltip`, `Breadcrumb`, `Banner`, `ViewState`. Each has a page here with its props, rules and behaviour.

## Consuming this system

- **Namespace (bundle global)**: `BoardsUI`. Load `components/bundle.css`, then `components/bundle.js`; React 18 and ReactDOM 18 come from the page (the canvas provides them; the previews load them as libraries).
- **On a Design canvas**: after the `support.js` line, `<link rel="stylesheet" href="ds/boardsui/components/bundle.css">` then `<script src="ds/boardsui/components/bundle.js"></script>`. Wrap each board's content in `<x-import component-from-global-scope="BoardsUI.Theme" theme="dark">` (`dark`, `light`, `hc-dark`, `hc-light`): it gives the content the token values of that VS Code theme. Then mount components by name, `<x-import component-from-global-scope="BoardsUI.WorkItemCard" …>`, with their props as attributes.
- `BoardsUI.Theme` and `BoardsUI.MotionDemo` (replays the motion rules) are design harnesses, not UI components. `BoardsUI.Previews.<Name>` renders a component's preview.
- Never copy a component's markup or CSS into a board: mount it. A board that explores a change in plain markup lives on the canvas's Explorations page until the change is made in the component.
