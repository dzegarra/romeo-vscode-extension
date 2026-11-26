# DetailsHeader

The top of the work item details page: the parent, the type and id with "See in Azure DevOps", the title, then who it is assigned to, sprint, badges, tags and design links.

## Props

`header` (`HeaderModel` of `detailsProtocol.ts`); `onOpen(id)` (a click on the parent), `onOpenWeb()` (See in Azure DevOps), `onOpenLink(url)` (a design link).

## Layout

1. Parent: `Breadcrumb` with the one parent, wrapped in a link that opens it. Absent without a parent.
2. Type tile, type name, `#id`; at the right "See in Azure DevOps" (only with a web URL).
3. Title, 20/26 600 (the approved new type step; wraps on any width).
4. Assignee (avatar and name, or "Unassigned" as text), then the sprint (accent when current), the card settings' badges ("Effort 8") and the tags; then the design links. A group that has nothing is not drawn.

## Rules

Sprint, badges, tags and links come from the view model; code names none. No photos: `Avatar` draws initials. Dark and light only.
