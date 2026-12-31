# ArrowLayer

The dependency arrows of the Release planner (032 T030). A port of the old `ArrowLayer`; the routes and the tags come from `core/planner/arrows.ts` (`buildArrows`), the page builds the scene from the layout in `webview/planner/arrowScene.ts`.

## Props

`arrows`, `related` (`DrawnArrow[]`, `DrawnRelated[]`), `width`, `height` (the board's pixels), `clip?` (the pixels on screen: only the arrows that touch it are drawn), `onGoTo?`, `inView?`, `hidden?`, `onUnfold?`, `editing?`, `lit?`, `litStrength?`, `chain?`. It sits as the last child of the board's body (`TeamsBoard` `overlay`), over the cards, and takes no pointer events but its tags, counts and labels.

## Rules

- At rest: faint (30%). Blue to an earlier sprint, amber in the same one (or when the predecessor has no sprint, dashed), red `late` when the predecessor's sprint comes after. Related links: dotted, grey.
- Hover: a card (`data-id` and `data-tip` `item`, `feature` or `epic`) brings the arrows that name it to full strength; a light runs along them. Only a class toggles, nothing renders again.
- Search or badges (042/FR-009): `lit` holds the tokens of the lit matches. An arrow (and its count, label, tags and Related line) that names none fades to a tenth, also when hovered. One that names a match is drawn as `litStrength` says: `resting` (default), as with no search; `full`, as on hover, whole route and tags.
- Chain (042/FR-010): `chain` is the token of the clicked card. Its arrows are at full strength whatever `litStrength` says; all others fade. It replaces `lit`.
- Both are written as `data-strength` (`lit`, `outside`), apart from the hover's class. Without `lit` and `chain` nothing changes.
- Neighbours side by side: a chevron. A long link: two dashed stubs at rest; hovered, the whole route and a tag at each end (`→ #12 · S43`) when the other end is off screen; a click on a tag scrolls there and flashes it.
- A roll-up between closed Features or folded Epics: one line with the number of links, in the worst kind. An arrow into a closed Feature ends on it at the item's sprint with "#id · S43". A click on the arrow, the number or the label unfolds what holds the item (`onUnfold`).
- Each end's lane gives the rails their sprint boundaries (a team's own cadence).
- Colours from the theme tokens (`--link`, `--warning-fg`, `--danger`); dark and light only.

Related lines (034): `related` holds the dotted lines between drawn cards; the page passes none unless "Generic links" is on. Arrows, chevrons, stubs, tags and Related lines write `data-link-line|a|b|from|to` (none on a roll-up); `markLinkTargets` (webview/contextMenu.ts) turns them into `data-vscode-context`.
