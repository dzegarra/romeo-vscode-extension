import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type {
  ProjectCapacity,
  ActivityRule,
  ActivityRuleSource,
} from "../../core/planner/people/settings.ts";
import { Button, CapacitySettings, PopoverPanel } from "../components/index.ts";
import s from "./CapacitySettingsPopover.module.css";
import type { RuleValuesState } from "../components/CapacitySettings/ActivityRules.tsx";
import type { CapacityData, PlannerHostMessage, PlannerMessage } from "../plannerProtocol.ts";
import { useHostMessages, vsCodeApi } from "../vscode.ts";

const send = (m: PlannerMessage): void => vsCodeApi().postMessage(m);

export interface CapacitySettingsPopoverProps {
  /** What the host last read; the dialog waits for it (the flags and the settings come with it). */
  capacity: CapacityData | undefined;
  /** The requirement level's plural name in the process (its type name, singular, comes with the data). */
  requirementPlural?: string;
  /** Shown; the parent keeps it rendered so that it can leave with its transition. */
  open: boolean;
  onClose: () => void;
  /** The header button the popover hangs from. */
  anchor: RefObject<HTMLElement | null>;
  /** Where the popover mounts. */
  container?: RefObject<HTMLElement | null>;
}

/** "Team A: 14 a sprint" for the teams that have a velocity, joined. */
function velocityLine(capacity: CapacityData): string | undefined {
  const known = capacity.velocity.filter((v) => v.value !== undefined);
  if (known.length === 0) return undefined;
  const short = capacity.units?.estimate.short;
  return known
    .map(
      (v) =>
        `${v.team}: ${String(Math.round((v.value ?? 0) * 10) / 10)}${short ? ` ${short}` : ""} a sprint`,
    )
    .join(" · ");
}

/** The Capacity settings in a popover under the header button (035/FR-005, FR-020): saved through `capacitySettings`, refused with the reason. */
export function CapacitySettingsPopover({
  capacity,
  requirementPlural,
  open,
  onClose,
  anchor,
  container,
}: CapacitySettingsPopoverProps) {
  const [saving, setSaving] = useState(false);
  const [refusal, setRefusal] = useState<string | undefined>();
  // What the host answered to `ruleValues`, by source and field: read only while a rule of that source is edited.
  const [values, setValues] = useState<Record<string, RuleValuesState>>({});
  const valuesKey = (source: ActivityRuleSource, field?: string) => `${source}\u0000${field ?? ""}`;
  const needValues = useCallback((source: ActivityRuleSource, field?: string) => {
    setValues((v) => {
      const held = v[valuesKey(source, field)];
      if (held && held.status !== "error") return v;
      return { ...v, [valuesKey(source, field)]: { status: "loading" } };
    });
    send({ type: "ruleValues", source, ...(field ? { field } : {}) });
  }, []);
  // The count of items the rules being edited give no activity: asked again a moment after each change.
  const [unmatched, setUnmatched] = useState(capacity?.unmatched);
  useEffect(() => setUnmatched(capacity?.unmatched), [capacity?.unmatched]);
  const seq = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const rulesChanged = useCallback((rules: ActivityRule[]) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      seq.current += 1;
      send({ type: "activityUnmatched", seq: seq.current, rules });
    }, 300);
  }, []);
  useHostMessages(
    useCallback(
      (data: unknown) => {
        const m = data as PlannerHostMessage | undefined;
        if (m?.type === "ruleValues") {
          const next: RuleValuesState = m.values
            ? { status: "ready", values: m.values }
            : { status: "error", error: m.error ?? "The values could not be read." };
          setValues((v) => ({ ...v, [valuesKey(m.source, m.field)]: next }));
          return;
        }
        if (m?.type === "activityUnmatched") {
          if (m.seq === seq.current) setUnmatched(m.unmatched);
          return;
        }
        if (m?.type !== "capacitySettingsResult") return;
        setSaving(false);
        if (m.ok) onClose();
        else setRefusal(m.reason ?? "The settings could not be saved.");
      },
      [onClose],
    ),
  );
  if (!capacity?.settings) {
    return (
      <PopoverPanel
        open={open}
        anchor={anchor}
        {...(container ? { container } : {})}
        label="Capacity settings"
        align="end"
        className={s.loading}
        onOpenChange={(next) => !next && onClose()}
        footer={<Button onClick={onClose}>Cancel</Button>}
      >
        <p className={s.text} role="status">
          Loading the capacity settings…
        </p>
      </PopoverPanel>
    );
  }
  const type = capacity.requirementType ?? "Item";
  const velocitySummary = velocityLine(capacity);
  return (
    <CapacitySettings
      key={JSON.stringify(capacity.settings)}
      project={capacity.projectKey?.split("/")[1] ?? "this project"}
      requirementType={type}
      {...(requirementPlural ? { requirementPlural } : {})}
      taskHoursAvailable={capacity.taskHoursAvailable === true}
      value={capacity.settings}
      estimateFields={capacity.estimateFields ?? []}
      {...(capacity.projectKey
        ? { settingKey: `romeo-azdo.planner.capacity · ${capacity.projectKey}` }
        : {})}
      {...(velocitySummary ? { velocitySummary } : {})}
      {...(refusal ? { refusal } : {})}
      saving={saving}
      activities={capacity.activities}
      {...(unmatched === undefined ? {} : { unmatched })}
      onRulesChange={rulesChanged}
      ruleValues={(source, field) => values[valuesKey(source, field)]}
      onNeedRuleValues={needValues}
      onSave={(value: ProjectCapacity) => {
        setRefusal(undefined);
        setSaving(true);
        send({ type: "capacitySettings", value });
      }}
      open={open}
      onCancel={onClose}
      onOpenGuide={(section) => send({ type: "openGuide", anchor: section })}
      anchor={anchor}
      {...(container ? { container } : {})}
    />
  );
}
