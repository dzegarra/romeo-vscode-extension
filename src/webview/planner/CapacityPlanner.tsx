import { useCallback, useEffect, useMemo, useState } from "react";
import { dayOfDate, type Day } from "../../core/planner/dates.ts";
import { CapacityHeader, PeopleBoard, TimelineFooter, ViewState } from "../components/index.ts";
import type { PlannerHostMessage, PlannerMessage } from "../plannerProtocol.ts";
import { useHostMessages, useVsCodeState, vsCodeApi } from "../vscode.ts";
import { buildCapacityBoard, PEOPLE_LABELS } from "./capacityBoard.ts";
import { CapacitySettingsDialog } from "./CapacitySettingsDialog.tsx";

const send = (m: PlannerMessage): void => vsCodeApi().postMessage(m);

type PlanMessage = Extract<PlannerHostMessage, { type: "plan" }>;
type CapacityMessage = Extract<PlannerHostMessage, { type: "capacity" }>;

interface Saved {
  open?: string[];
}

export interface CapacityPlannerProps {
  /** The local day, for tests and stories (a fixed "today"). */
  today?: Day;
}

/**
 * The Capacity planner's page (035): the header and the People board, from the plan the host sends and the capacity it
 * reads while this page is shown. The same bundle as the Release planner, booted with `view: "capacity"`.
 */
export function CapacityPlanner({ today: fixedToday }: CapacityPlannerProps) {
  const [message, setMessage] = useState<PlanMessage | undefined>();
  const [capacity, setCapacity] = useState<CapacityMessage | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [saved, setSaved] = useVsCodeState<Saved>({});
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(saved.open));
  const [unassignedOpen, setUnassignedOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const today = fixedToday ?? dayOfDate(new Date());

  useEffect(() => {
    setSaved({ open: [...open] });
  }, [open, setSaved]);
  useHostMessages(
    useCallback((data: unknown) => {
      const m = data as PlannerHostMessage | undefined;
      switch (m?.type) {
        case "plan":
          setMessage(m);
          setError(undefined);
          break;
        case "capacity":
          setCapacity(m);
          break;
        case "loading":
          setLoading(m.loading);
          break;
        case "error":
          setError(m.message);
          break;
        default:
          break;
      }
    }, []),
  );
  useEffect(() => {
    send({ type: "ready" });
    send({ type: "capacityNeeded", visible: true });
  }, []);

  const grouping = message?.options?.grouping ?? "team";
  const everyone = message?.options?.everyone ?? false;
  const setOption = (
    option: { name: "grouping"; value: "team" | "person" } | { name: "everyone"; value: boolean },
  ) => {
    send({ type: "setOptions", options: [option] });
    // Shown at once; the host's next plan has the kept value.
    setMessage((m) =>
      m && m.options ? { ...m, options: { ...m.options, [option.name]: option.value } } : m,
    );
  };

  const plan = message?.plan;
  const board = useMemo(
    () =>
      plan
        ? buildCapacityBoard({
            plan,
            ...(capacity ? { capacity } : {}),
            grouping,
            everyone,
            today,
            open,
            unassignedOpen,
            onToggleUnassigned: () => setUnassignedOpen((o) => !o),
          })
        : undefined,
    [plan, capacity, grouping, everyone, today, open, unassignedOpen],
  );
  const toggleRow = (key: string): void =>
    setOpen((set) => {
      const next = new Set(set);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <div className="pl-screen">
      <CapacityHeader
        grouping={grouping}
        {...(board?.modeLabel ? { modeLabel: board.modeLabel } : {})}
        {...(board ? { unassigned: board.unassigned, withoutSkill: board.withoutSkill } : {})}
        unmatchedRules={0}
        noVelocity={board?.noVelocity ?? []}
        everyone={everyone}
        onEveryone={(value) => setOption({ name: "everyone", value })}
        onGrouping={(value) => setOption({ name: "grouping", value })}
        onSettings={() => setSettings(true)}
      />
      <div className="pl-capacity-board" tabIndex={0} aria-label="Capacity planner board">
        {board ? (
          <PeopleBoard
            columns={[]}
            axisRows={board.axisRows}
            axisLabel={board.axisLabel}
            groups={board.groups}
            labels={PEOPLE_LABELS}
            {...(board.note ? { note: board.note } : {})}
            loading={loading && !plan}
            overText={(meter) =>
              `${String(Math.round((meter.planned - meter.capacity) * 10) / 10)}${board.unit}`
            }
            onToggleRow={toggleRow}
            onFoldAll={(mode) => setOpen(mode === "unfold" ? new Set(board.laneKeys) : new Set())}
            onOpen={(id) => send({ type: "openItem", id })}
          />
        ) : error ? (
          <div className="pl-state">
            <ViewState kind="error" title="The release could not be loaded" />
          </div>
        ) : (
          <PeopleBoard columns={[]} groups={[]} labels={PEOPLE_LABELS} loading />
        )}
      </div>
      <TimelineFooter footer={{ loading: message?.footer ?? "", asleep: [] }} busy={loading} />
      {settings && (
        <CapacitySettingsDialog
          capacity={capacity}
          {...(plan?.levels.requirement.name
            ? { requirementPlural: plan.levels.requirement.name }
            : {})}
          onClose={() => setSettings(false)}
        />
      )}
    </div>
  );
}
