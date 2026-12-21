# Split plan: SharedCapacity

Status: not started. Start after `057-ui-consistency` is merged. Delete this file in the last commit of the split.

`src/webview/components/SharedCapacity/SharedCapacity.tsx` has 2511 lines; `SharedCapacityBoard` alone has 520 and `PersonSection` 337. Split it with no change in behaviour or look, until it passes the lint limits (400 lines a file, 250 a function).

Find code by name, not by line number: the file may have changed since this was written. Line counts are estimates.

## Steps

One commit per step. All new files go in the same folder.

| Step | New file                   | What moves                                                                                                                                                                                                  | Lines |
| ---- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| 1    | `shared.ts`                | Types used by several files (`BarAddress`, `BarEdits`, `RepeatPreview`, `RepeatAim`, `WriteState`, `DaysOffRange`), constants, `barKey`, `writeKeyOf`, `dayInLane`, `TimeUnit`, `hText`, `round1`, `infoOf` | 150   |
| 2    | `WriteMark.tsx`            | `WriteMark`                                                                                                                                                                                                 | 70    |
| 2    | `PersonDays.tsx`           | `DayColumn`, `PersonDays`, `withPendingDays`                                                                                                                                                                | 180   |
| 2    | `DayCard.tsx`              | `DayCard`, `DayCardContent`, `cardLabel`, `EditedDot`                                                                                                                                                       | 220   |
| 2    | `EditorPopover.tsx`        | `EditorPopover`, used by both editors                                                                                                                                                                       | 90    |
| 2    | `DaysOffBand.tsx`          | `OffBandView`, `OffEditor`                                                                                                                                                                                  | 190   |
| 2    | `ExactCard.tsx`            | `ExactCard`, `prefillOf` and the card's size constants                                                                                                                                                      | 210   |
| 2    | `SharedCapacityLegend.tsx` | `SharedCapacityLegend`                                                                                                                                                                                      | 45    |
| 3    | `SprintBarView.tsx`        | `SprintBarView`, `withTyped`, `segmentLabel`                                                                                                                                                                | 300   |
| 3    | `PersonLane.tsx`           | New component: the body of `person.lanes.map` in `PersonSection` (bars, readout, exact-hours card)                                                                                                          | 150   |
| 3    | `PersonSection.tsx`        | `PersonSection`, `SectionProps`, `SectionHandlers`, `PersonView`, `LaneFold`, `sameWrites`, `shallowEqual`, `personViewOf`                                                                                  | 330   |
| 4    | `useBoardLayout.ts`        | People column width, panel size, scroll container, `fit`                                                                                                                                                    | 70    |
| 4    | `useWheelEdit.ts`          | The native wheel listener                                                                                                                                                                                   | 80    |
| 4    | `useRepeatAim.ts`          | `aim`, `held`, and the pointer and modifier-key listeners                                                                                                                                                   | 90    |
| 4    | `useSectionHandlers.ts`    | Hover, band, drag, calendar and exact-card state, and the `handlers` object                                                                                                                                 | 160   |

`SharedCapacity.tsx` keeps the public component, its props, the loading, empty and error states, and the board's composition: about 350 lines.

## What must not change

- **Stable props.** `handlers`, `x`, `dayAt` and `stableBars` keep their identity between draws, and `PersonSection` keeps its custom `memo` comparison. Otherwise every person redraws on hover (056/D2, D5).
- **Listeners read refs.** The wheel and pointer listeners read the latest values through refs (`live`, `editBars`, `ui`, `calls`). Do not turn those into effect dependencies: subscribing again could break a gesture midway.
- **One wheel gesture, one owner.** The wheel's target is kept between events, and the wheel also sets the sign of `aim`: pass `setAim` from `useRepeatAim` to `useWheelEdit`.
- **`RenderCount` ids** (`Cap.Section`, `Cap.Person`, `Cap.Lane`, `Cap.Bar`) stay on the same elements.
- **`SharedCapacity.module.css` stays whole.** Splitting it is a separate task.

## Checks

- After each step: `npm run test:changed`, `npm run lint`, `npm run typecheck`.
- After steps 3 and 4, also: `npx vitest run src/webview/planner/CapacityPlanner.perf.browser.test.tsx`.
- Before the last commit: `npm run check`, and `ui-check` on the SharedCapacity stories in both themes.

## Last step

- Point the importers at the new files where needed: `components/index.ts`, `planner/useSharedCapacity.ts`, `planner/CapacityPlanner.tsx`, and the component's story and browser test.
- Remove `SharedCapacity.tsx` from the exempt files in `.oxlintrc.json`; `npm run lint` must still pass.
- Delete this file.
