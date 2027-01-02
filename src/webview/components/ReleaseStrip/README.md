# ReleaseStrip

The release on one line (032 T018), a port of the old `ReleaseStrip` on days: the past, the sprints created, the projected rest hatched, today, the marks and the end, with a window for what the board shows.

## Props

`start`, `end`, `today` (days); `createdUntil?` (finish of the last sprint created); `from`, `to` (the days on screen: the window); `startLabel`, `endLabel`; `createdLabel?` ("sprints created until Jan 8"); `marks?` (`{ day, label }`, placed by `core/planner/stripFlags.ts`); `todayLabel?`; `onCenter?(day)`.

## Rules

- Flags: today first, then the marks in day order; a flag with no room is a short pole with a tooltip. "Sprints created until..." is written only when it does not touch the end labels.
- A click on the strip centres the board on that day; dragging the window keeps the grabbed spot. The window is at least 0.6% wide.
- The planner's only mark is "work ends by <day>", when the release has that date (043/FR-010).
- Marks of the past are greyed. Today is amber like the axis's today. Tokens only: both themes.
