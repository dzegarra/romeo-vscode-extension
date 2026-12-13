# CapacityBreakdownCard

The card a person's load meter opens on hover and keyboard focus (047): the sum behind the meter, top to bottom. Header (avatar, name, team badge), the sprint line, the meter (`LoadMeter`), then Working days, Hours (per activity and the total), Units (velocity share or fixed ratio steps; estimates only) and Work. Each step is a line: operator on the left, result on the right, the result line under a hairline. Zero lines are left out.

## Props

`breakdown` (`CapacityBreakdown` from `core/planner/people/breakdown.ts`: the webview only formats it), `mode` (`taskHours` or `pbiEstimates`), `sprintName`, `when?` ("6 of 10 days left", "starts Jan 25", "ended Jan 8"), `activities?` (the process's Activity list: the n-th takes `--activity-n`, none is `--fg-muted`, "Unassigned"), `velocitySprints?`.

## Rules

- No surface of its own: `HoverCardHost` (`PopoverCard`) draws it, 300 px. `renderCapacityCard` in `planner/capacityCard.tsx` puts it there.
- States: current sprint (from today), future sprint, over (total, or in one activity), no capacity entered, no velocity or no team hours, past sprint (work only).
- The ratio's last line shows the unrounded capacity beside the one rounded result.
- Tokens only: both themes with no extra rule.
