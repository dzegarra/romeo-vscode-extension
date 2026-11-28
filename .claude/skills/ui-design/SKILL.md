---
name: "ui-design"
description: "Design a new component, pattern, screen or layout (or a port or variant) on the Sprint sidebar canvas before any code is written. Use when a UI task is labelled [UI:new], [UI:port] or [UI:variant] and its design task is open, or when asked to design UI."
argument-hint: "What to design, and the task id"
user-invocable: true
disable-model-invocation: false
---

# UI design (launcher)

The design runs in the `ui-designer` sub-agent (Opus), so the canvas files it reads stay out of this chat.

1. Launch `ui-designer` with a short brief: the spec folder and task id, what to design, its path (new design, port or variant), its reference, and which spec sections and plan UI rows matter. Do not paste the spec; the agent reads the files.
2. When it reports, open the board for the owner (Artifact `open` with the canvas link), give the agent's questions, and ask for approval. Stop until the owner answers.
3. Feedback: send it to the same agent with `SendMessage`. Repeat step 2.
4. Approval: send "approved" to the same agent. It folds the approved design into the existing boards of its final page (no separate proposal boards), removes the exploration board and records it in tasks.md. The agent cannot publish: publish its files yourself, every round, without asking.

If the chat ended before approval, launch a new `ui-designer` and tell it the board's name on Explorations.

For a long redesign (many rounds of visual changes), suggest a separate design chat instead: the owner talks to the designer directly, and closes the chat after approval. In that chat (on Opus), follow `.claude/agents/ui-designer.md` yourself and ask the owner directly.
