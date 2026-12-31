import type { Day } from "../../../core/planner/dates.ts";
import { rangeText } from "../../../core/board/dateText.ts";
import { Button } from "../Button/Button.tsx";
import { DaysOffCalendar } from "../DaysOffCalendar/DaysOffCalendar.tsx";
import { DaysOffPopover } from "../DaysOffCalendar/DaysOffPopover.tsx";
import { calendarMonths, type PersonRow, type SharedModel } from "./model.ts";
import type { SectionHandlers } from "./shared.ts";
import s from "./SharedCapacity.module.css";

/** A person's "Days off…" button and its calendar, at the right of its line. */
export function DaysOffButton({
  person,
  model,
  open,
  initialToggled,
  setCalendar,
  onSave,
  onCompareCalendar,
}: {
  person: PersonRow;
  model: SharedModel;
  open: boolean;
  initialToggled?: Day[];
  setCalendar: SectionHandlers["setCalendar"];
  onSave: SectionHandlers["toggleDaysOff"];
  /** The user's own row with no calendar connected (061/FR-001). */
  onCompareCalendar?: () => void;
}) {
  return (
    <span className={s.offButton}>
      <DaysOffPopover
        open={open}
        onClose={() => setCalendar(undefined)}
        content={
          <DaysOffCalendar
            {...(onCompareCalendar ? { onCompareCalendar } : {})}
            person={person.name}
            span={`${rangeText(Math.max(model.from, model.today), model.to)}, all teams`}
            months={calendarMonths({
              from: model.from,
              to: model.to,
              today: model.today,
              bands: person.off,
            })}
            {...(initialToggled ? { initialToggled } : {})}
            onSave={(days) => {
              onSave(person.id, days);
              setCalendar(undefined);
            }}
            onCancel={() => setCalendar(undefined)}
          />
        }
      >
        <Button
          variant="icon"
          compact
          label="Days off…"
          expanded={open}
          onClick={() => setCalendar(open ? undefined : person.id)}
        >
          <span className={s.beach} aria-hidden="true">
            🏖️
          </span>
        </Button>
      </DaysOffPopover>
    </span>
  );
}
