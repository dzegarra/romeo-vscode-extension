import { useCallback, useEffect, useState } from "react";
import type { ProjectCapacity } from "../../core/planner/people/settings.ts";
import { CapacitySettings } from "../components/index.ts";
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
  return known
    .map((v) => `${v.team}: ${String(Math.round((v.value ?? 0) * 10) / 10)} a sprint`)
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
  useEffect(() => {
    if (!needsRead) return undefined;
    send({ type: "capacityNeeded", visible: true });
    return () => send({ type: "capacityNeeded", visible: false });
  }, [needsRead]);
  useHostMessages(
    useCallback(
      (data: unknown) => {
        const m = data as PlannerHostMessage | undefined;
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
