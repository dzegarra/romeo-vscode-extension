# Constitution

The principles every spec, plan and change of this extension follows. A spec or a pull request that breaks one of them must say which one and why, and the change is reviewed as an amendment of this file.

## I. Any process, no configuration

The extension works with every Azure DevOps Boards process: the four system processes (Basic, Agile, Scrum, CMMI) and any inherited process built from them, with renamed or added work item types, states and backlog levels.

- Work item type names, state names, backlog level names and process-specific field reference names are **never written in the code**. They come from the process metadata of the project and the backlog configuration of the team (see [002-process-model](../../specs/002-process-model/spec.md)).
- The code may name only what every process shares: the `System.*` fields, the link type reference names (`System.LinkTypes.*`), the category ids of the requirement and task levels (`Microsoft.RequirementCategory`, `Microsoft.TaskCategory`) and of the bug category (`Microsoft.BugCategory`) (portfolio levels can be custom, with ids like `Custom.<guid>`), and the five state categories (`Proposed`, `InProgress`, `Resolved`, `Completed`, `Removed`).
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

Tokens are never logged, printed, sent anywhere but Azure DevOps, or written to disk in clear text. Request logs keep method, shortened URL, status, duration, feature and rate-limit headers only.

## VIII. Specs first

A feature starts as a spec in `specs/<nnn>-<name>/spec.md` (user stories, functional requirements with stable ids, acceptance scenarios, success criteria). The plan and the tasks come after the spec is agreed, and the code after them. When the code has to differ from the spec, the spec is corrected in the same change.

**Design first.** A feature that shows something is designed before its view code is written: its components, their states and the tokens as stories (Storybook, open to everyone), its screens drawn with recorded data of several processes. The owner's private design system and canvas are built from those same stories and components; nobody needs them to contribute. The view code then follows the design, with the same component names and props. When building shows the design cannot work as drawn, the design is updated in the same change as the code.

**Version**: 1.2.0 · **Ratified**: 2026-11-14 · **Amended**: 2026-11-15 (VIII: design first; Storybook as the open design reference)
