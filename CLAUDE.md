# Working notes

- Rules: `.specify/memory/constitution.md`. Before any UI work: `docs/design-system.md`.
- Format only with oxfmt: `npx oxfmt <files>` for the files you changed, or `npm run format` for all. Never run Prettier (including `npx prettier`): this project does not use it, and its output differs. Lint with `npm run lint` (oxlint), not ESLint.
- A new chat per stage of a spec, with Opus: (1) specify + plan, (2) tasks, (3) implement, one user story per chat. spec.md, plan.md and tasks.md carry the state, so a new chat reads them instead of the old chat's history. At the end of a stage, commit and say which stage comes next. Don't continue into the next stage in the same chat.
- specify asks its clarification questions itself; run clarify only if questions remain. Run analyze only for a large spec (more than 4 stories or 25 tasks).
- plan writes plan.md only (no research.md, data-model.md, quickstart.md or contracts/): see `.specify/templates/overrides/plan-template.md`. tasks.md leaves out parallel examples and team strategy. Size limits: spec 10 KB, plan 8 KB, tasks 12 KB.
- Implement: delegate the tasks to Sonnet sub-agents. They also run the tests, lint and type check and report in a few lines. The main chat coordinates, reviews diffs (not whole files) and ticks tasks. It never reads screenshots; `ui-check` does.
- UI themes: dark and light only; no high contrast (docs/design-system.md).
- UI: if the plan creates or changes UI (any path), draft the designs on the canvas with `/ui-design`. It runs the `ui-designer` sub-agent (Opus), so the canvas files stay out of the main chat. Ask the owner to approve the designs. Implement no UI before an explicit approval.
- Keep the constitution and specs short.
- For a small change, edit plan.md or tasks.md directly instead of regenerating them.
