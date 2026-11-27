# ActionBar

The buttons of the work item details panel (012 story 3): the next step highlighted, Checkout with its menu, and ⋯.

## Props

`actions` (the view model's `ActionsModel`: `primary`, `checkout` with its `menu` and `primary`, `more`), `running?` (the action in progress), `disabled?`, `checkedOut?`, `onAction(name)`.

## Behaviour

- **Next step**: `actions.primary` is the highlighted `Button` (Create branch, Create pull request, Publish !N, Open PR !N). A draft pull request keeps Open PR beside Publish as a secondary button.
- **Checkout** is the highlighted step only when `actions.checkout.primary` is set (the branch is not checked out here and there is no pull request): an accent split button whose chevron opens its menu (Delete branch…). Otherwise Checkout and Delete branch… sit in ⋯.
- **⋯** holds Reload, See in Azure DevOps and every action that did not fit. It is absent when there is nothing in it.
- **Running**: the running step is replaced by an accent button saying what it does ("Creating branch…") with a spinner; the rest wait.
- **Disabled**: the whole bar is dimmed and nothing fires.
- The menus are `role="menu"`: arrow keys move, Escape and a click outside close them.
