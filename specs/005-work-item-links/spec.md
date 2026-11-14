# Feature Specification: Work item links

**Feature**: `005-work-item-links` · **Created**: 2026-11-14 · **Status**: Draft · **Phase**: 1

**Input**: Work items are tied together by links that every process shares: parent and child, predecessor and successor, related, duplicate. The extension must read them in both directions with the right meaning, say which predecessors are still open, and keep the development links (branches, pull requests) for later phases.

## User Scenarios & Testing

### User Story 1: Open predecessors on the card (Priority: P1)

A card shows how many of its predecessors are still open, and which ones, so the user knows what they are waiting for.

**Why this priority**: dependencies are the most common reason work stalls, and the link exists in every process.

**Independent Test**: Agile story #12 has predecessor #16 (New): its card shows "Waiting for 1: #16 Store cards securely (New)".

**Acceptance Scenarios**:

1. **Given** an item with a `System.LinkTypes.Dependency-Reverse` link to #16, **When** its card is shown, **Then** #16 is a predecessor (API-PROC-10), and it is open while #16's category is not "done for dependencies" (FR-004).
2. **Given** all predecessors are closed, **When** the card is shown, **Then** no waiting line is shown.
3. **Given** a predecessor that cannot be read, **When** the card is shown, **Then** it is not counted as open (constitution II) and the tooltip says "1 predecessor not readable".
4. **Given** an item that is itself closed, **When** the card is shown, **Then** no waiting line is shown.

### User Story 2: Parents and children (Priority: P1)

The hierarchy used by 004 (cards, rows, breadcrumbs) comes from the parent and child links.

**Acceptance Scenarios**:

1. **Given** a `Hierarchy-Reverse` relation, **When** the item is read, **Then** the target is its parent; `Hierarchy-Forward` targets are its children. `System.Parent` gives the same parent id without the relations (API-WI-3).
2. **Given** a parent in another project, **When** the breadcrumb is built, **Then** it is read like any item (ids are organization-wide, API-ORG-1).

### User Story 3: Related items and duplicates (Priority: P2)

The card lists related items and tells duplicates apart from their original.

**Acceptance Scenarios**:

1. **Given** Agile story #17 holds a `Duplicate-Reverse` ("Duplicate Of") link to #16, **When** the cards are shown, **Then** #17 is "duplicate of #16" and #16 is "has duplicate #17".
2. **Given** a `System.LinkTypes.Related` link, **When** the card is shown, **Then** both items list each other as related.

### User Story 4: Development links kept for later (Priority: P3)

Branch, commit, pull request and build links (`ArtifactLink`) are parsed into typed references and kept on the item, so phase-two features can use them with no new request. Phase one shows only their count.

### Edge Cases

- Links in both directions are returned on both items: the extension never adds the reverse itself.
- A link to an item that was deleted or is in a project the user cannot read: ignored silently, counted as "not readable".
- Link types other than the ones named here (test links, Affects, custom link types of the organization): kept with their reference name and shown generically ("Tested By #123") only in a details view of a later spec.
- Many links (an Epic with hundreds of children): children of portfolio items are not read in phase one; only counts from the relations.
- A link between work items added or removed does not change the item's revision or changed date (API-WI-5): see 006/FR-009. Development links do (API-DEV-3).
- A deleted item disappears from the links of the items that pointed to it (API-DEL-1).

## Requirements

### Functional Requirements

- **FR-001**: Relations MUST be read with the work items (`$expand=relations`, API-WI-3) and parsed by reference name: `Hierarchy-Reverse` = parent, `Hierarchy-Forward` = child, `Dependency-Reverse` = predecessor, `Dependency-Forward` = successor, `Duplicate-Reverse` = this item is a duplicate of the target, `Duplicate-Forward` = the target is a duplicate of this item, `Related` = related (API-PROC-10).
- **FR-002**: The target id MUST be taken from the end of the relation URL (`…/workItems/{id}`); a URL that does not match is ignored.
- **FR-003**: Predecessors, related items and duplicates of the listed items MUST be read in the same batches as the other missing items of 004 (fields only, no relations), never one request per link.
- **FR-004**: A predecessor is **open** unless its category is in the setting "done for dependencies", default `Completed`, `Removed` and `Resolved` (a resolved predecessor has delivered its part). [NEEDS CLARIFICATION: confirm that `Resolved` counts as done by default.]
- **FR-005**: The card MUST show the count of open predecessors and their id, title and state; unreadable ones are excluded from the count and mentioned in the tooltip.
- **FR-006**: Duplicates MUST be shown on both sides (story 3), using the direction of FR-001.
- **FR-007**: `ArtifactLink` relations MUST be parsed into typed references: branch `vstfs:///Git/Ref/{projectId}%2F{repoId}%2FGB{branch}`, commit `vstfs:///Git/Commit/{projectId}%2F{repoId}%2F{commitId}`, pull request `vstfs:///Git/PullRequestId/{projectId}%2F{repoId}%2F{prId}`, others kept raw with their `attributes.name`; `%2F` MUST be decoded case-insensitively (Azure DevOps writes `%2f`) (verified, API-DEV-1).
- **FR-008**: Link parsing MUST be a pure module with tests on the recorded relations of the four projects.

### Key Entities

- **WorkItemLinks**: parent id, child ids, predecessor ids, successor ids, related ids, duplicate-of id, duplicate ids, development references, other links.
- **DevelopmentReference**: kind (branch, pull request, commit, build, other), project id, repository id, name or id, raw URL.

## Success Criteria

- **SC-001**: For the seeded links of the four projects (parent, predecessor, related, duplicate), both ends are parsed with the right meaning in 100 % of cases.
- **SC-002**: Showing predecessors adds no request beyond the batches of 004/SC-002.

## Assumptions

- The link types named here exist in every organization (they are system link types).
