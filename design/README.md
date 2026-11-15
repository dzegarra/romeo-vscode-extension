# Design

The source of the two design artifacts:

- **Boards UI** (design system): <https://claude.ai/artifact/P5bjAEWMJHGj9TurJDdphC>
- **Sprint sidebar** (design canvas): <https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL>

Both are private to their owner. Nothing here is edited on the artifacts by hand: a change is made here and both are republished together.

## One copy of each component

A component lives in exactly one place: `src/webview/components/<Name>/` (`<Name>.tsx`, `<Name>.module.css`, `README.md`). The extension's webviews import it; the design build bundles the same files into Boards UI's `components/bundle.js` (global `BoardsUI`), and the canvas boards mount them from there with `<x-import component-from-global-scope="BoardsUI.<Name>">`. A board holds only layout and data, never a component's markup or CSS (`design/design.test.ts` fails otherwise).

| File                             | What it is                                                                                                                                                           |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tokens.ts`                      | The tokens: Boards UI's `tokens.json`, the theme classes of previews and boards, and the generated `src/webview/tokens.css`                                          |
| `data.ts`                        | The canvas data, from the recorded fixtures (placeholder identities only: "You", "User 2", example-org)                                                              |
| `previews.tsx`, `previewMeta.ts` | One preview per component (its Boards UI page), and where it sits                                                                                                    |
| `canvas.ts`                      | The boards: layout plus the components they mount, with their props                                                                                                  |
| `bundle/`                        | The bundle entry, and two design harnesses that are not UI components: `Theme` (token values of a default VS Code theme) and `MotionDemo` (replays the motion rules) |
| `system/`                        | Boards UI's README (brand book) and cover                                                                                                                            |
| `scripts/build.ts`               | Builds everything into `design/out/` and writes `src/webview/tokens.css`                                                                                             |
| `scripts/render.ts`              | Renders the boards and previews locally, screenshots them, checks the sidebar boards fit                                                                             |

## Workflow

1. Change the component (code, CSS, README) or the data or boards here. A new component gets its folder with a README (props, rules, behaviour), a preview in `previews.tsx` and `previewMeta.ts`, and its export in `components/index.ts`, in the same change.
2. `npm run design:build -- --canvas-index <canvas.json read from the canvas just before>` (the generator keeps every key of the live index it does not own).
3. `CHROME_PATH=<chrome> npm run design:render`: look at `design/out/shots/`; every sidebar board must fit.
4. Ask the owner, then publish both artifacts together:
   - Boards UI: read its `project/design-system.json` and the files you replace, then publish `design/out/ds/project/**` (the index last, keeping its live keys).
   - Sprint sidebar: read `project/canvas.json`, then publish `design/out/canvas/project/**` and re-install the design system: copy `project/tokens.json`, `project/components/bundle.js` and `project/components/bundle.css` from Boards UI into `project/ds/boardsui/` and update the `designSystems` record's version.

Explorations: the canvas's Explorations page is for drafts in plain, editable markup. Once agreed, the change goes into the component and the draft is deleted.
