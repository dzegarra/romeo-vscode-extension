# RefBadge

The id of a work item or a pull request: icon plus id without `#`, the one badge for every id in the webviews.

## Props

`kind`: `item` (`type`, `category?`, `stateName?`) | `pr` (`state`: `draft` | `active` | `merged` | `abandoned`, `needsYou?`) | `prChip` (`chip`: `PrChipState`); `id`; `size`: `sm` (16) | `md` (20); `title?`; `onClick?`; `tabIndex?` (`-1` inside a card); `abbrev?` (text between icon and id, from `refAbbrev`: `PBI`, `PR`; the tooltip keeps the full type name; the sidebar passes none).

## Rules

An item without `category` is neutral; with one it takes the category colour (Proposed dashed, Removed struck). Completed items and merged PRs are filled solid in `--success` with `--success-fg` for icon and id (4.5:1 in dark and light); no other state is filled. An unknown icon id draws a dot. A PR needing the user is amber (`--warning-fg`), with the reason in the tooltip. The native tooltip reads type, id, title, state. With `onClick` it is a button and the click stops at the card around it.

## PR chip

`kind="prChip"` tells a PR in a card fold by glyph, edge and colour: draft (`git-pr-draft`, dashed, muted), in review (`git-pr`, solid, `--link`), CI failed (`git-pr`, 1 px `--danger` edge, tinted), ready to merge (`git-pr`, solid `--success` edge), completed (`git-pr`, filled `--success`). The tooltip reads `PR <id> · <state>` (Draft, In review, CI failed, Ready to merge, Completed); the row shows the title. `menu` takes the same right-click attributes as `pr`.

## Built on

A thin wrapper over `Badge` (baby-ui slug `badge`, `components/ui/badge`), tone `color` with `--tone` from the state; a clickable one is the baby-ui `button` (`raw`) drawn with the same classes. Done and merged are `solid`, draft and proposed `dashed`, removed and abandoned struck. No CSS module.
