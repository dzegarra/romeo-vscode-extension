# TeamBadge

The team of a work item or a pull request: its initials on a colour taken from its name. Shown only when two or more teams are followed (018 FR-006).

## Props

`name` (the full team name: the tooltip and the source of the rest); `initials?` (from `teamBadges`, which adds a letter when two followed teams share initials; default from the name); `colour?` (palette index 0 to 5; default from the name); `size`: `md` (20 px) | `sm` (16 px), exactly as high as a RefBadge; `open?` (draws the tooltip open).

## Rules

Initials are the first letters of the name's words (three at most), or the first three letters of a single word; the word "Team" is dropped. The colour is one of six hues at the lightness and saturation of the avatars'. The tooltip (`Hint`) says "Team: " and the full name; the badge is an image named the same. Outlined with the colour mixed into `--fg`, which keeps 4.5:1 in dark and light.

## Built on

A thin wrapper over `Badge` (baby-ui slug `badge`, `components/ui/badge`): tone color, the team palette colour as --tone; 12ch. No CSS module.
