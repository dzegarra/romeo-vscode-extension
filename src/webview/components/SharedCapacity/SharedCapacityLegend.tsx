import { unitsOf } from "../../../core/planner/people/units.ts";
import { cx } from "../cx.ts";
import { activityColor } from "./activityColor.ts";
import { type SharedModel } from "./model.ts";
import s from "./SharedCapacity.module.css";
import { hText } from "./shared.ts";

/** What the colours and marks of the Members capacity view mean; the page places it (a popover under the header). */
export function SharedCapacityLegend({ model }: { model: SharedModel }) {
  const time = model.units?.time ?? unitsOf(undefined).time;
  const u = time.short;
  return (
    <div className={s.legend}>
      {model.activities.map((a) => (
        <span key={a.key}>
          <i className={s.key} style={{ background: activityColor(a.colour) }} />
          {a.label}
        </span>
      ))}
      {model.activities.length > 0 && <span className={s.sep} aria-hidden />}
      <span>
        <i className={cx(s.key, s.underKey)} />
        Under {hText(model.dailyTarget)} {u}: amber gap
      </span>
      <span>
        <i className={cx(s.key, s.overKey)} />
        Over: red top, above the line
      </span>
      <span>
        <i className={cx(s.key, s.offKey)} />
        Days off
      </span>
      <span className={s.sep} aria-hidden />
      <span>
        <i className={cx(s.key, s.editedKey)} />
        Edited, not saved
      </span>
      <span>
        <i className={cx(s.key, s.pastKey)} />
        Past: read-only
      </span>
      <span>
        <span className={s.warnText}>{"⚠"}</span> a problem: hover the icon
      </span>
    </div>
  );
}
