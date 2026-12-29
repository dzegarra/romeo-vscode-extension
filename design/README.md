# Design

The source of the two design artifacts:

- **Boards UI** (design system): <https://claude.ai/artifact/P5bjAEWMJHGj9TurJDdphC>
- **Sprint sidebar** (design canvas): <https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL>

Both are private to their owner, and both are built from the stories of the components: contributors use Storybook (`npm run storybook`) and never need them. Nothing here is edited on the artifacts by hand: a change is made in the source and both are republished together.

## One copy of each component

A component lives in exactly one place: `src/webview/components/<Name>/` (`<Name>.tsx`, `<Name>.module.css`, `README.md`, `<Name>.stories.tsx`). Its stories are the only place its states are drawn: Storybook shows them one by one, and its Boards UI preview shows them together. The extension's webviews import it; the design build bundles the same files into Boards UI's `components/bundle.js` (global `BoardsUI`), and the canvas boards mount them from there with `<x-import component-from-global-scope="BoardsUI.<Name>">`. A board holds only layout and data, never a component's markup or CSS (`design/design.test.ts` fails otherwise).

| File                                                 | What it is                                                                                                                                                           |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tokens.ts`                                          | The tokens: Boards UI's `tokens.json`, the theme classes of previews and boards, and the generated `src/webview/tokens.css`                                          |
| `data.ts`                                            | The canvas data, from the recorded fixtures (placeholder identities only: "You", "User 2", example-org)                                                              |
| `previews.tsx`, `storyPreview.tsx`, `previewMeta.ts` | The Boards UI preview of each component, drawn from its stories as their `parameters.boardsUI` says (row, column, hidden stories…), and where it sits on its page    |
| `canvas.ts`                                          | The boards: layout plus the components they mount, with their props                                                                                                  |
| `bundle/`                                            | The bundle entry, and two design harnesses that are not UI components: `Theme` (token values of a default VS Code theme) and `MotionDemo` (replays the motion rules) |
| `system/`                                            | Boards UI's README (brand book) and cover                                                                                                                            |
| `scripts/build.ts`                                   | Builds everything into `design/out/` and writes `src/webview/tokens.css`                                                                                             |
| `scripts/render.ts`                                  | Renders the boards and previews locally, screenshots them, checks the sidebar boards fit                                                                             |

The icons are plain files: `media/icon.png` is the 256 px store logo (replace the file to change it), and `media/boards.svg` is the one-color 24 px activity bar line drawing, traced from a 1024 px PNG and scaled down in its viewBox.

## Workflow

Every UI piece takes one of three paths ([docs/design-system.md](../docs/design-system.md)):

- **New design** (a new component, pattern, screen or layout). It is drafted on the Sprint sidebar canvas's **Explorations** page (`/ui-design`) and approved there by the owner. Once approved, it moves to its final page on the canvas and is the reference the code reproduces.
- **Port** and **variant**. These are built in code and reviewed in Storybook: the stories of each component and the screens of each page (`src/webview/myWork/Screens.stories.tsx`, the real page fed from `data.ts`).

The Storybook review is a fidelity check, not a second design review. Once built, the code is the source of truth: the canvas and Boards UI are not republished to follow it. The steps below are for when the owner asks for a full rebuild.

1. Change the component (code, CSS, README, stories) or the data or boards here, and look at it in Storybook (`npm run storybook`). A new component gets its folder with a README (props, rules, behaviour), its stories, its line in `previewMeta.ts` and its export in `components/index.ts`, in the same change.
2. `npm run design:build -- --canvas-index <canvas.json read from the canvas just before>` (the generator keeps every key of the live index it does not own).
3. `CHROME_PATH=<chrome> npm run design:render`: a local check before publishing (every sidebar board must fit; `design/out/shots/` shows why when one does not). The shots are not the review.
4. Publish both artifacts together:
   - Boards UI: read its `project/design-system.json` and the files you replace, then publish `design/out/ds/project/**` (the index last, keeping its live keys).
   - Sprint sidebar: read `project/canvas.json`, then publish `design/out/canvas/project/**` and re-install the design system: copy `project/tokens.json`, `project/components/bundle.js` and `project/components/bundle.css` from Boards UI into `project/ds/boardsui/` and update the `designSystems` record's version.

Explorations: the canvas's Explorations page holds new designs while they are drafted (in plain, editable markup, mounting Boards UI components where they exist). Once approved, a design moves to its final page. Once it is built, the component and its stories are the source of truth.
