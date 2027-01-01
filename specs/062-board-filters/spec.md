# Feature Specification: Board filters

**Feature Branch**: `062-board-filters`

**Created**: 2027-01-01

**Status**: Placeholder, to specify

## Scope

One Filter button, with the same look and rules, on the Release planner, the Capacity planner and the Sprint timeline. Each board offers its own properties. It comes after 042, whose search box it sits beside.

Agreed with the owner on 2027-01-01:

- **Button**: "Filter", beside the search box. On the Release planner it replaces the Badges button (042/FR-008), and Badges becomes one of its properties. It opens a list of properties; each opens its values, with counts.
- **Chips**: one per property in use ("Type: PBI ×"), in a row under the header that exists only while something is filtered, with "Clear all". A click on a chip reopens its values.
- **State**: lists the states by name, as the process names them, not the state categories.
- **Picking, not hiding**: nothing is ticked at first and everything is lit; ticking values lights what has them. The sidebar's approach (every value shown, untick to hide) is not used: it suits a short list, while a planner can hold thousands of items, with many tags and assignees.
- **More fields…**: adds any field of the process to the list (Priority, for example). The added fields are remembered per project.
- **Combining**: values of one property with OR; properties and the search text with AND. Every field has a "None" value; number fields also take a range.
- **What is filtered**: PBIs and Bugs; on the timeline, the top-level rows. The parents of a match stay lit.
- **What does not match** fades, as with the search (042/FR-004). Nothing moves and no total changes. A "Hide the rest" switch is left for later.
- **Lifetime**: the filters end when the panel closes, as the search does (042/FR-005); only the added fields are kept.

| Property     | Release planner | Capacity planner    | Sprint timeline     |
| ------------ | --------------- | ------------------- | ------------------- |
| Type         | yes             | yes                 | yes                 |
| State        | yes             | yes                 | no                  |
| Tags         | yes             | yes                 | yes                 |
| Badges       | yes             | yes, no "No sprint" | no                  |
| Assignee     | yes             | no (People button)  | no (People button)  |
| Effort       | yes             | yes                 | through More fields |
| More fields… | yes             | yes                 | yes                 |

## To look at when specifying

- The planners read type, state, assignee and effort today. `System.Tags` is read only with a capacity tag rule (035/FR-011), so it joins the batch read for everyone; an added field joins it when it is added. What the timeline reads is still to check.
- Long value lists (Tags, Assignee): a box to search the values, the ticked ones first, and how the rest are ordered. `PickerPopover` already has a filter row and checkbox rows.
- A chip with many values ticked: how it is shortened ("Tags: api, web +3").

To specify, on branch `062-board-filters`: `/speckit-specify` with `--number 062 --short-name board-filters --allow-existing-branch`, so it reuses this folder.
