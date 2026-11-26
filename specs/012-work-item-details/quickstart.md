# Quickstart: checking the details panel

Prerequisites: `npm run build`, F5 (Extension Development Host), signed in to the test organization, the four test projects followed (docs/phase-one-validation.md). The test organization may be written freely.

1. **Open and read (story 1)**, on each project: in the sidebar, click a card's id → the panel opens; click elsewhere on the card → it only unfolds. Hover → the Open icon opens it; right-click → Open. The header, the states of the type in process order (Basic: To Do, Doing, Done), the description, the children and the fields are shown. The request log shows at most 1 request (SC-001).
2. **Back and Pin**: click the parent in the breadcrumb, then Back. Pin; open another item from the sidebar → it opens in the reused panel, the pinned tab stays. Open the pinned id again → its tab comes forward.
3. **By id and from the status bar**: "Azure DevOps: Open work item…" with an id of someone else → opened, no track. Check out a branch of a listed item → its status bar item opens the panel.
4. **State move (story 2)**: on Scrum, move a backlog item to an InProgress state → no confirmation, written, the sidebar follows. Move it to Done → inline confirmation; Cancel writes nothing. Change its title in the browser, then move it in the panel → refused, Reload offered. Try each `confirmStateMove` value.
5. **Track and actions (story 3)**: on Agile, a story with no branch → Create branch highlighted; create it → Create pull request highlighted; create a draft → Publish; publish → Open PR #N.
6. **Before completion and Dependencies (story 4)**: on CMMI, A predecessor of B, both in the current sprint, A active → B lists A and the risk mark. Add a field to `ado.details.beforeCompletion.fields` and leave it empty → listed. Complete A → cleared at the next refresh.
7. **Tasks and activity (story 5)**: on Basic, an Issue with tasks → task list with state buttons; Add task → created under the Issue, assigned to you, same iteration and area. Scroll to the activity → its requests appear in the log only then; scroll again later → no new request for completed PRs.
8. **Silence**: open an item linking a deleted item and a PR of a repository you cannot read → no warning, those parts left out (SC-004).
9. **Fidelity**: `npm run storybook`, the panel's Screens and every new component's stories in the dark and light themes; run the `ui-check` agent against the approved canvas boards.
