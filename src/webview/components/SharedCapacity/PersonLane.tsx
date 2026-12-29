import { type Day } from "../../../core/planner/dates.ts";
import { AnimatePresence } from "motion/react-sync";
import { RowLabel } from "../Board/RowLabel.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { RenderCount } from "../../pageStore.ts";
import { BoardGrid } from "../BoardGrid/BoardGrid.tsx";
import { cx } from "../cx.ts";
import { type PersonRow, type SharedModel } from "./model.ts";
import { type RepeatKey } from "./barGesture.ts";
import s from "./SharedCapacity.module.css";
import { SprintBarView } from "./SprintBarView.tsx";
import {
  type BarAddress,
  type BarEdits,
  barKey,
  writeKeyOf,
  type SectionHandlers,
  type LaneGrid,
  type PersonView,
} from "./shared.ts";
import type { SharedCapacityProps } from "./SharedCapacity.tsx";
import { ExactCard, prefillOf } from "./ExactCard.tsx";

/** One team's lane of a person: its bars, the repeat's readout and the exact-hours card. */
export function PersonLane({
  lane,
  person,
  model,
  x,
  grid,
  dayAt,
  fit,
  h,
  readOnly,
  bars,
  repeatKey,
  writeStates,
  retry,
  canLeave,
  canJoin,
  exact,
  view,
  target,
}: {
  lane: PersonRow["lanes"][number];
  person: PersonRow;
  model: SharedModel;
  x: (d: Day) => number;
  grid: LaneGrid;
  dayAt: (el: Element, clientX: number) => Day;
  fit: (left: number, cardW: number) => number;
  h: SectionHandlers;
  readOnly: boolean;
  bars: BarEdits | undefined;
  repeatKey: RepeatKey;
  writeStates: SharedCapacityProps["writeStates"];
  retry: (() => void) | undefined;
  canLeave: boolean;
  canJoin: boolean;
  exact: BarAddress | undefined;
  view: PersonView | undefined;
  target: number;
}) {
  const exactBar =
    exact?.teamId === lane.teamId
      ? lane.bars.find((b) => b.sprintId === exact.sprintId)
      : undefined;
  // "not a member" (060/FR-008) goes first: it is the last to be cut.
  const note = [lane.part?.notMember ? "not a member" : "", lane.part?.teamOff ?? ""]
    .filter(Boolean)
    .join(" · ");
  return (
    <RenderCount id="Cap.Lane">
      <div className={cx(s.row, s.lane)}>
        <RowLabel
          density="compact"
          badgeTitle
          title={
            <span title={lane.part?.teamOff}>
              <TeamBadge name={lane.team} />
            </span>
          }
          lines={
            note
              ? [
                  <span className={s.laneNote} title={note}>
                    {note}
                  </span>,
                ]
              : []
          }
        />
        <div className={s.dy}>
          <BoardGrid
            scale={grid.scale}
            currentSprint
            rowsBands={[{ top: 0, sprints: grid.sprintsOf(lane.team) }]}
          />
          {lane.bars.map((b) => (
            <SprintBarView
              key={b.sprintId}
              bar={b}
              personId={person.id}
              activities={model.activities}
              x={x}
              edit={bars}
              repeatKey={repeatKey}
              dayAt={dayAt}
              mark={view?.marks.get(
                barKey({
                  personId: person.id,
                  teamId: b.teamId,
                  sprintId: b.sprintId,
                }),
              )}
              aim={h.setAim}
              onExact={h.setExact}
              locked={readOnly}
              write={
                writeStates?.[
                  writeKeyOf({
                    personId: person.id,
                    teamId: b.teamId,
                    sprintId: b.sprintId,
                  })
                ]
              }
              onRetry={retry}
            />
          ))}
          {view?.readout && view.readout.teamId === lane.teamId && (
            <span
              className={s.readout}
              role="status"
              style={{
                left: fit(x(view.readout.day) + 8, view.readout.text.length * 7 + 24),
              }}
            >
              {view.readout.text}
            </span>
          )}
          <AnimatePresence>
            {exact && exactBar && (
              <ExactCard
                key={barKey(exact)}
                person={person}
                team={lane.team}
                bar={exactBar}
                prefill={prefillOf(lane.bars, exactBar)}
                activities={model.activities}
                workingDays={model.workingDays}
                target={target}
                left={x(exactBar.drawnFrom ?? exactBar.start)}
                span={x(exactBar.end) - x(exactBar.drawnFrom ?? exactBar.start)}
                onCancel={() => h.setExact(undefined)}
                {...(canLeave && !exactBar.joins
                  ? {
                      onRemove: () => {
                        h.leaveTeam({
                          personId: person.id,
                          teamId: lane.part?.teamId ?? lane.teamId,
                          fromSprintId: exact.sprintId,
                          onlyThis: true,
                        });
                        h.setExact(undefined);
                      },
                    }
                  : {})}
                onSave={(hours) => {
                  // A join and its hours are one write (two would race).
                  if (canJoin && exactBar.joins)
                    h.join(
                      {
                        personId: person.id,
                        teamId: lane.part?.teamId ?? lane.teamId,
                        fromSprintId: exact.sprintId,
                        onlyThis: true,
                      },
                      hours,
                    );
                  else bars?.set?.(exact, hours);
                  h.setExact(undefined);
                }}
              />
            )}
          </AnimatePresence>
        </div>
      </div>
    </RenderCount>
  );
}
