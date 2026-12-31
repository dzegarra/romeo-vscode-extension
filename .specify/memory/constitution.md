# Constitution

The principles every spec, plan and change of this extension follows. A spec or a pull request that breaks one of them must say which one and why, and the change is reviewed as an amendment of this file.

## I. Any process, no configuration

The extension works with every Azure DevOps Boards process: the four system processes (Basic, Agile, Scrum, CMMI) and any inherited process built from them, with renamed or added work item types, states and backlog levels.

- Work item type names, state names, backlog level names and process-specific field reference names are **never written in the code**. They come from the process metadata of the project and the backlog configuration of the team (see [002-process-model](../../specs/002-process-model/spec.md)).
- The code may name only what every process shares: the `System.*` fields, the link type reference names (`System.LinkTypes.*`), the category ids of the requirement and task levels (`Microsoft.RequirementCategory`, `Microsoft.TaskCategory`) and of the bug category (`Microsoft.BugCategory`) (portfolio levels can be custom, with ids like `Custom.<guid>`), and the five state categories (`Proposed`, `InProgress`, `Resolved`, `Completed`, `Removed`).
- One exception (owner, 2026-12-08): `Microsoft.VSTS.Common.StateChangeDate`, when the item last changed state. Every system process sets it on every type (custom types included). An XML process on Azure DevOps Server can drop it, so a missing value counts as unknown (II).
- A behaviour that only makes sense for one team's way of working (a branch naming rule, a required tag, a field that must be set before a state) is not built in. It can come later as an opt-in, configurable rule, off by default.

## II. Unknown means silent

When data is missing, unreadable or not configured (a team with no sprints, a link to a work item in a project the user cannot read, a state the metadata does not list), the extension shows less, and never shows a false warning. A false alarm costs more trust than a missed one.

## III. Read first, write on purpose

Reading is the default. A write to Azure DevOps only happens on an explicit user action, says what it will change, and refuses to overwrite a change made by someone else meanwhile (revision test). No background process writes.

## IV. A small request budget

Azure DevOps throttles, and an organization is shared by many people. Every feature states its request cost in its spec:

- batch reads (up to 200 work items per request), never one request per item when a batch exists;
- cache what cannot change (a revision, a moment in the past) and keep process and team metadata for a while;
- ask only for what changed since the last read;
- fetch only for views that are visible.

## V. Verified facts only

What the specs say about the Azure DevOps REST API is verified against real answers, and written once in [docs/azure-devops-api.md](../../docs/azure-devops-api.md) with the date and the projects it was checked on. A fact taken from elsewhere is marked as not verified until it is.

The test organization has one project per system process. A spec holds only when it holds on all four of them ([docs/phase-one-validation.md](../../docs/phase-one-validation.md)).

## VI. Pure logic, tested on the four processes

Decisions (which items to show, how a state is classified, which sprint is current) live in pure modules with no `vscode` import, tested with recorded API answers of the four processes. The VS Code parts are thin wrappers.

## VII. Secrets stay secret

Tokens are never logged, printed, sent anywhere but Azure DevOps, or written to disk in clear text. A calendar link the user pastes ([061](../../specs/061-my-calendar-days-off/spec.md)) is a secret too: it is sent only to its own address, and never logged. Request logs keep method, shortened URL, status, duration, size, feature, cache source and rate-limit headers only. The one exception is an opt-in log of request and answer bodies, off by default, that warns when turned on and never holds a header ([037](../../specs/037-render-and-diagnostics/spec.md) FR-014).

## VIII. Specs first

A feature starts as a spec in `specs/<nnn>-<name>/spec.md` (user stories, functional requirements with stable ids, acceptance scenarios, success criteria). The plan and the tasks come after the spec is agreed, and the code after them. When the code has to differ from the spec, the spec is corrected in the same change.

**Design first.** A feature that shows something names, for each UI piece, its path (new design, port or variant) and its reference before its view code is written (IX). The view code reproduces the reference. Once built, the code and its stories (Storybook, open to everyone) are the source of truth; the owner's private canvas is not kept in sync, and nobody needs it to contribute.

## IX. UI

- Design tokens only ([docs/design-system.md](../../docs/design-system.md)): no hard-coded colours, spacing, font sizes or radii. Inline styles only for values computed at runtime (a width, a position, a colour from the process passed as a CSS variable).
- Reuse an approved component before making a new one. When the old project has the piece (UI or logic), port it and generalize it rather than rebuild it (design-system.md, "Port first").
- Controls come only from the catalogue (Storybook "Design system / Catalogue"): no raw `<button>`, `<input>` or `<select>` and no hand-set spacing, radius, colour or type. A new variant is approved and added to the catalogue first.
- Every component and screen handles its relevant states: loading, empty, error, disabled.
- A new visual pattern needs an approved design before it is implemented.
- Components are generic: no organization, project, team or workflow of one user built in (I).

**Version**: 1.7.0 · **Ratified**: 2026-11-14 · **Amended**: 2026-12-31 (VII: calendar links)
