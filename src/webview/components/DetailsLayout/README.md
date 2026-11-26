# DetailsLayout

The work item details page: a bar with Back and the pin, the header block, then the main column and the side column. `DetailsPageState` is the page while there is nothing to read (loading, unreadable, signed out).

## Props

`DetailsLayout`: `header` (everything above the columns: header, state bar, track), `children` (main column), `side` (side column, omitted when empty), `pinned`, `canGoBack`, `backLabel` ("Back to #23"), `pinLabel`, `onBack`, `onPin`.

`DetailsPageState`: `status` (`loading` | `unreadable` | `signedOut`, from `DetailsViewModel`), `id?`, `canGoBack`, `backLabel`, `onBack`, `onAction` (the `command` of the action: `reload`, `signIn`).

## Rules

The main column is at least 560 px wide; the side column is 280 to 320 px beside it. When the page is under 900 px wide (a container query, so it follows the panel, not the window) the side column falls below the main one at full width. Back shows only when there is somewhere to go back to; the pin is accent-tinted and filled when pinned. The page states are `ViewState` in a bordered box under the same bar.

## Behaviour

Back and the pin are icon buttons with a label and a tooltip; the pin has `aria-pressed`.
