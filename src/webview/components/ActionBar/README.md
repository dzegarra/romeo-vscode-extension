# ActionBar

The buttons of the work item details panel (012 story 3, 013 FR-001), drawn in the header's `actions` slot after See in Azure DevOps: the next step highlighted, Checkout with its menu, and ⋯.

## Props

`actions` (the view model's `ActionsModel`: `primary`, `checkout` with its `menu` and `primary`, `more`), `running?` (the action in progress), `disabled?`, `checkedOut?`, `narrow?`, `onAction(name)`.

## Behaviour

- **Next step**: `actions.primary` is the highlighted `Button` (Create branch, Create pull request, Publish !N, Open PR !N). A draft pull request keeps Open PR beside Publish as a secondary button.
- **Checkout** is the highlighted step only when `actions.checkout.primary` is set (the branch is not checked out here and there is no pull request): an accent split button whose chevron opens its menu (Delete branch…). Otherwise Checkout is a quiet outlined split beside the next step ("Checked out", no action, once the branch is here) with Delete branch… in its menu.
- **Narrow** (`narrow`, the panel is below 560 px: `useNarrow`): only the highlighted button stays; what `headerOverflow` moves (Checkout, Delete branch…, the red one) is listed first in ⋯, then its own entries.
- **⋯** holds All actions… (always first, above a separator: the item's whole right-click menu in a QuickPick, 017 FR-013; `onAction("allActions")`), then what did not fit, Reload and See in Azure DevOps. It is always drawn, also for an item that is not in my list.
- **Running**: the running step is replaced by an accent button saying what it does ("Creating branch…") with the shared `Spinner` (`onFill`); the rest wait (dimmed).
- **Disabled**: the whole bar is dimmed and nothing fires.
- The menus are baby-ui dropdown menus (components/Menu): arrow keys move, Escape and a click outside close them; Checkout is a `SplitButton` (components/Button), its quiet beside-the-next-step form is secondary.
