# DetailsHeader

The top of the work item details page: the parents, the type and id with "See in Azure DevOps", the title, then who it is assigned to, iteration, area, badges, tags and design links.

## Props

`header` (`HeaderModel` of `detailsProtocol.ts`); `onOpen(id)` (a click on a crumb), `onOpenWeb()` (See in Azure DevOps), `onOpenLink(url)` (a design link), `actions?` (a node: the action buttons, 013).

## Layout

1. Parents: `Breadcrumb` with every ancestor, top first; a crumb opens its item (`onOpen`). Absent without a parent.
2. Type tile, type name, `#id`; at the right "See in Azure DevOps" (only with a web URL), then the `actions` slot (the details page passes `ActionBar`: next step, Checkout, ⋯) on the same line with the same gap; both wrap with the line. From 500 to 559 px of the panel they stay on one line, right-aligned, and the type name is dropped; below 500 px the line wraps. At 560 px or less the page passes `narrow` to `ActionBar` (`headerOverflow` moves Checkout into ⋯).
3. Title, 20/26 600 (the approved new type step; wraps on any width).
4. Assignee (avatar and name, or "Unassigned" as text), then the iteration (the `Badge` with a calendar, accent when current; its last path segment) and the area (a quiet folder label), each with a `Hint` tooltip "Iteration: <path>" / "Area: <path>"; then the card settings' badges ("Effort 8") and the tags; then the design links. A group that has nothing is not drawn.

## Rules

Iteration, area, badges, tags and links come from the view model; code names none. No photos: `Avatar` draws initials. Dark and light only.
