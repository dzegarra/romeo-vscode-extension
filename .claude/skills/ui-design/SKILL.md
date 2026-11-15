---
name: "ui-design"
description: "Design a new component, pattern, screen or layout on the Sprint sidebar canvas before any code is written (the [UI:new] path of docs/design-system.md). Use when a UI task is labelled [UI:new], or when asked to design new UI."
argument-hint: "What to design, and the task id"
user-invocable: true
disable-model-invocation: false
model: opus
---

# UI design (new design path)

The override to Opus lasts one turn. If the chat is still on the session model, tell the owner to run `/model opus` for the iterations.

1. Read `docs/design-system.md` and load the `frontend-design` skill.
2. Name what the design builds on: the tokens, and the approved components it reuses (the table in docs/design-system.md). For a redesign (such as Track), also name the visual input: the current component's stories, or the old project's board.
3. Draw it on the **Explorations** page of the Sprint sidebar canvas (its link is in `design/README.md`).
   - Mount the real components from the installed Boards UI wherever one exists.
   - Draw new parts in plain markup using token values only.
   - Show every relevant state: loading, empty, error, disabled.
   - Use the sidebar widths 260, 300 and 340 px, and generic data only ("You", "User 2", example-org).
4. Stop and ask the owner to approve. Iterate on Explorations until they do.
5. On approval, move the board from Explorations to its final page on the canvas. Record the board's name, its page and the canvas link in the design task in tasks.md, and tick the task.
6. The approved board is now the reference: the implementer reproduces it and does not reinterpret it. After implementation the code is the source of truth, and the canvas is not updated to follow it.
