// The user's calendar on the Capacity planner's page (061/FR-001, FR-007–FR-010): holds the host's `calendar`
// message, compares it with the capacities of `sharedData` (the days off not yet answered applied) and gives the
// props of the user's row and of the footer. It sends only `calendar*` and `sharedNeeded`; Add is the view's write.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { monthDay } from "../../core/board/dateText.ts";
import { calendarDifferences, dayRuns } from "../../core/calendar/compare.ts";
import { dayOfDate, dayToIso, type Day } from "../../core/planner/dates.ts";
import { takesPartIn } from "../../core/planner/people/participation.ts";
import type { CalendarDaysOffData } from "../components/CalendarDaysOff/types.ts";
import { toAdd } from "../components/CalendarDaysOff/types.ts";
import type {
  CalendarData,
  CapacityData,
  PlannerHostMessage,
  PlannerMessage,
  SharedData,
} from "../plannerProtocol.ts";
import { keepEqual } from "./stableModel.ts";
import type { HeldDaysOff, SharedCapacityState } from "./useSharedCapacity.ts";

/** A read older than this gives no days to add (FR-010). */
const TOO_OLD_MS = 7 * 86_400_000;

type Connected = Extract<CalendarData, { connected: true }>;

export interface CalendarState {
  /** The user's row; undefined while nothing about the calendar shows. */
  me: string | undefined;
  /** Connected: the marks and the list of the user's row. Stays the same object while equal. */
  data: CalendarDaysOffData | undefined;
  /** Not connected: the link in the user's own days-off calendar (FR-001). */
  onCompare: (() => void) | undefined;
  /** The footer note's count of days to add. */
  days: number;
  /** The footer note of a calendar that could not be read (FR-010). */
  unread: { since: string; retrying: boolean } | undefined;
  retry: () => void;
  connect: () => void;
  listOpen: boolean;
  setListOpen: (open: boolean) => void;
  /** The host's `calendar`: true when taken. */
  onHost: (m: PlannerHostMessage) => boolean;
}

/** The capacities with the user's days off as the screen holds them: an edited list, and the ranges being added. */
function withHeld(data: SharedData, held: HeldDaysOff, me: string): SharedData["capacities"] {
  const list = held.daysOff[me];
  const adding = held.adding[me] ?? [];
  if (!list && adding.length === 0) return data.capacities;
  return data.capacities.map((c) => {
    const mine = c.people[me];
    if (!mine) return c;
    const daysOff = [...(list ?? mine.daysOff), ...adding];
    return { ...c, people: { ...c.people, [me]: { ...mine, daysOff } } };
  });
}

export function useCalendar(input: {
  send: (m: PlannerMessage) => void;
  today: Day;
  shared: Pick<SharedCapacityState, "held" | "addDaysOffRanges" | "addConflict" | "unsaved">;
  /** The Members capacity view is shown: it asks for `sharedData` itself. */
  members: boolean;
  capacity: CapacityData | undefined;
  capacityBusy: boolean;
}): CalendarState {
  const { send, today, shared, members, capacity, capacityBusy } = input;
  const { held, addConflict, unsaved } = shared;
  const [calendar, setCalendar] = useState<CalendarData | undefined>();
  const [retrying, setRetrying] = useState(false);
  const [listOpen, setListOpen] = useState(false);

  // The other views compare too, for the footer note. They ask for `sharedData` only once the planner has read the
  // capacities of this plan, which are held: no Azure DevOps request (FR-011). Once per capacity; never over edits
  // that were not saved, which a new `sharedData` drops.
  const connected = calendar?.connected === true;
  const asked = useRef<CapacityData | undefined>(undefined);
  useEffect(() => {
    if (members) {
      asked.current = capacity;
      return;
    }
    if (!connected || capacity?.mode === undefined || capacityBusy || unsaved > 0) return;
    if (asked.current === capacity) return;
    asked.current = capacity;
    send({ type: "sharedNeeded" });
  }, [members, connected, capacity, capacityBusy, unsaved, send]);

  // Nothing shows without the user's key, or with the user in no team sprint of the release.
  const data = held.data;
  const key = calendar?.me;
  const takesPart =
    key !== undefined &&
    data !== undefined &&
    data.capacities.some(
      (c) =>
        takesPartIn(c.people, key) &&
        !data.sprints.some(
          (s) => s.teamId === c.teamId && s.sprintId === c.sprintId && s.afterRelease,
        ),
    );
  const me = takesPart ? key : undefined;

  const retry = useCallback((): void => {
    setRetrying(true);
    send({ type: "calendarRetry" });
  }, [send]);
  const connect = useCallback((): void => send({ type: "calendarConnect" }), [send]);
  const latest = useRef({ shared, me });
  latest.current = { shared, me };
  const actions = useMemo<
    Pick<CalendarDaysOffData, "onAdd" | "onIgnore" | "onRestore" | "onRetry" | "onConnectAgain">
  >(
    () => ({
      onAdd: (difference) => {
        const { shared: view, me: person } = latest.current;
        if (person !== undefined) view.addDaysOffRanges(person, dayRuns(difference.days));
      },
      onIgnore: (days) => send({ type: "calendarIgnore", days }),
      onRestore: (days) => send({ type: "calendarRestore", days }),
      onRetry: retry,
      onConnectAgain: connect,
    }),
    [send, retry, connect],
  );

  const read: Connected | undefined = calendar?.connected ? calendar : undefined;
  const last = useRef<CalendarDaysOffData | undefined>(undefined);
  const shown = useMemo(() => {
    if (!read || me === undefined || !data) return (last.current = undefined);
    const now = Date.now();
    const tooOld = now - read.readAt > TOO_OLD_MS;
    const built: CalendarDaysOffData = {
      differences: calendarDifferences({
        me,
        days: read.days,
        ignored: read.ignored,
        readAt: read.readAt,
        failed: read.failed,
        now,
        today,
        capacities: withHeld(data, held, me),
        sprints: data.sprints,
        teamDaysOff: data.teamDaysOff,
      }),
      ignored: read.ignored.filter((d) => d >= dayToIso(today)),
      ...(read.failed || tooOld
        ? {
            notRead: {
              since: dayToIso(dayOfDate(new Date(read.readAt))),
              ...(tooOld ? { tooOld } : {}),
            },
          }
        : {}),
      ...(addConflict ? { conflict: true } : {}),
      ...actions,
    };
    // Equal data keeps its object: the user's section is memoized.
    return (last.current = keepEqual(last.current, built));
  }, [read, me, data, held, today, addConflict, actions]);

  const readAt = read?.readAt;
  const notRead = shown?.notRead !== undefined;
  const unread = useMemo(
    () =>
      notRead && readAt !== undefined
        ? { since: monthDay(dayOfDate(new Date(readAt))), retrying }
        : undefined,
    [notRead, readAt, retrying],
  );

  const onHost = useCallback((m: PlannerHostMessage): boolean => {
    if (m.type !== "calendar") return false;
    const { type: _type, ...rest } = m;
    setCalendar(rest);
    setRetrying(false);
    return true;
  }, []);

  return {
    me,
    data: shown,
    onCompare: calendar && !calendar.connected && me !== undefined ? connect : undefined,
    days: shown ? toAdd(shown).reduce((n, d) => n + d.days.length, 0) : 0,
    unread,
    retry,
    connect,
    listOpen,
    setListOpen,
    onHost,
  };
}
