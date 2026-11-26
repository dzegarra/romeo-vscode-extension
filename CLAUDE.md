# Working notes

- Rules: `.specify/memory/constitution.md`. Before any UI work: `docs/design-system.md`.
- One spec per chat: run all its Spec Kit phases (specify, clarify, plan, tasks, analyze, implement) in the same chat, with Opus. spec.md, plan.md and tasks.md carry the state.
- Implement: delegate the tasks to Sonnet sub-agents; the main chat coordinates, reviews and runs the checks.
- UI themes: dark and light only; no high contrast (docs/design-system.md).
- UI: if the plan creates or changes UI (any path), draft the designs on the canvas (`/ui-design`) with Opus, never Sonnet (a sub-agent doing design work runs with `model: opus`), and ask the owner to approve them. Implement no UI before an explicit approval.
- Keep the constitution and specs short.
- Implement a few tasks per session, not the whole list.
- For a small change, edit plan.md or tasks.md directly instead of regenerating them.
