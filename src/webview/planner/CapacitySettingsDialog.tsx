import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ProjectCapacity,
  SkillRule,
  SkillRuleSource,
} from "../../core/planner/people/settings.ts";
import { CapacitySettings } from "../components/index.ts";
import type { SkillValuesState } from "../components/CapacitySettings/SkillRules.tsx";
import type { CapacityData, PlannerHostMessage, PlannerMessage } from "../plannerProtocol.ts";
import { useHostMessages, vsCodeApi } from "../vscode.ts";

const send = (m: PlannerMessage): void => vsCodeApi().postMessage(m);

export interface CapacitySettingsDialogProps {
  /** What the host last read; the dialog waits for it (the flags and the settings come with it). */
  capacity: CapacityData | undefined;
  /** The requirement level's plural name in the process (its type name, singular, comes with the data). */
  requirementPlural?: string;
  /** Ask the host for the capacity (the Release planner does not read it unless asked). */
  needsRead?: boolean;
  onClose: () => void;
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

/** The Capacity settings over the page (035/FR-005, FR-020): saved through `capacitySettings`, refused with the reason. */
export function CapacitySettingsDialog({
  capacity,
  requirementPlural,
  needsRead,
  onClose,
}: CapacitySettingsDialogProps) {
  const [saving, setSaving] = useState(false);
  const [refusal, setRefusal] = useState<string | undefined>();
  // What the host answered to `skillValues`, by source and field: read only while a rule of that source is edited.
  const [values, setValues] = useState<Record<string, SkillValuesState>>({});
  const valuesKey = (source: SkillRuleSource, field?: string) => `${source}\u0000${field ?? ""}`;
  const needValues = useCallback((source: SkillRuleSource, field?: string) => {
    setValues((v) => {
      const held = v[valuesKey(source, field)];
      if (held && held.status !== "error") return v;
      return { ...v, [valuesKey(source, field)]: { status: "loading" } };
    });
    send({ type: "skillValues", source, ...(field ? { field } : {}) });
  }, []);
  // The count of items the rules being edited give no skill: asked again a moment after each change.
  const [unmatched, setUnmatched] = useState(capacity?.unmatched);
  useEffect(() => setUnmatched(capacity?.unmatched), [capacity?.unmatched]);
  const seq = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const rulesChanged = useCallback((rules: SkillRule[]) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      seq.current += 1;
      send({ type: "skillUnmatched", seq: seq.current, rules });
    }, 300);
  }, []);
  useEffect(() => {
    if (!needsRead) return undefined;
    // The page keeps the reads on for the marks of work assigned outside: the dialog only asks, never turns off.
    send({ type: "capacityNeeded", visible: true });
    return undefined;
  }, [needsRead]);
  useHostMessages(
    useCallback(
      (data: unknown) => {
        const m = data as PlannerHostMessage | undefined;
        if (m?.type === "skillValues") {
          const next: SkillValuesState = m.values
            ? { status: "ready", values: m.values }
            : { status: "error", error: m.error ?? "The values could not be read." };
          setValues((v) => ({ ...v, [valuesKey(m.source, m.field)]: next }));
          return;
        }
        if (m?.type === "skillUnmatched") {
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
      <div className="pl-modal" role="status">
        Loading the capacity settings…
        <button type="button" onClick={onClose}>
          Cancel
        </button>
      </div>
    );
  }
  const type = capacity.requirementType ?? "Item";
  const velocitySummary = velocityLine(capacity);
  return (
    <div className="pl-modal" onKeyDown={(e) => e.key === "Escape" && onClose()}>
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
        skillValues={(source, field) => values[valuesKey(source, field)]}
        onNeedSkillValues={needValues}
        onSave={(value: ProjectCapacity) => {
          setRefusal(undefined);
          setSaving(true);
          send({ type: "capacitySettings", value });
        }}
        onCancel={onClose}
        onOpenGuide={(anchor) => send({ type: "openGuide", anchor })}
      />
    </div>
  );
}
