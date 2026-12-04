# Working notes

- Rules: `.specify/memory/constitution.md`. Before any UI work: `docs/design-system.md`.
- Format only with oxfmt: `npx oxfmt <files>` for the files you changed, or `npm run format` for all. Never run Prettier (including `npx prettier`): this project does not use it, and its output differs. Lint with `npm run lint` (oxlint), not ESLint.
- A new chat per stage of a spec, with Opus: (1) specify + plan, (2) tasks, (3) implement, in the chats that tasks.md plans: tasks.md ends with an "Implement chats" section that groups the stories into as few chats as keeps each one light (stories that touch the same files or depend on each other share a chat; independent ones get their own). spec.md, plan.md and tasks.md carry the state, so a new chat reads them instead of the old chat's history. At the end of a stage, commit and say which stage comes next. Don't continue into the next stage in the same chat. No orchestrator chat and no Opus "stage" sub-agents: the stage chat itself is the only coordinator.
- specify asks its clarification questions itself; run clarify only if questions remain. Run analyze only for a large spec (more than 4 stories or 25 tasks).
- plan writes plan.md only (no research.md, data-model.md, quickstart.md or contracts/): see `.specify/templates/overrides/plan-template.md`. tasks.md leaves out parallel examples and team strategy. Size limits: spec 18 KB, plan 15 KB, tasks 20 KB. Never trim a file on your own for being over its limit: just say in the stage's closing message that it exceeds the threshold (name the file and its size); trim only when the user asks.
- Ports (a feature the old project already has): the spec lists the old files and only what changes (about 2–3 KB), not the old behaviour rewritten in prose. Few, coarse tasks (one per story is fine).
- Implement: delegate the tasks to Sonnet sub-agents, directly from the stage chat. Brief each one with the task, the files (old and new) and the checks, in a few lines; don't make it read long docs it doesn't need. They run the tests, lint and type check and report in a few lines. The main chat reviews diffs (not whole files) and ticks tasks. It never reads screenshots; `ui-check` does.
- UI themes: dark and light only; no high contrast (docs/design-system.md).
- UI: `[UI:new]` and `[UI:variant]` (and a port whose look changes) get canvas designs with `/ui-design` (the `ui-designer` sub-agent, Opus) and the owner's explicit approval before any UI code. A faithful `[UI:port]` skips the canvas round: the old component is the reference.
- One width: designs, stories and ui-check use 300 px. Other widths or screen densities only when a task is about how the layout behaves at that width.
- Canvas boards: one file per board holding both themes (no dark/light pairs), under about 30 KB, one board per screen or component. Once a feature is built, its stories are the reference and its board is frozen: no redrawing boards to match the code.
- Commits: one short subject line (under ~80 characters), a few body lines at most. Tick tasks in the same commit as the work; don't commit only to tick.
- Tick tasks with a lowercase `[x]`, never `[X]` (even where speckit says `[X]`): oxfmt rewrites it and `npm run check` fails.
- Keep the constitution and specs short.
- For a small change, edit plan.md or tasks.md directly instead of regenerating them.
