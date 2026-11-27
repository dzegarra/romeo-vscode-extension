import type { StateBarModel, StateOption } from "../../webview/detailsProtocol";
import { sameName } from "../process/names";
import { typeInfo } from "../process/processModel";
import type { DetailsInputs } from "./inputs";

// The state bar (012/FR-004, FR-019): the states of the item's type in process order (API-PROC-9),
// from the metadata only. Pure.

type Item = NonNullable<DetailsInputs["item"]>;

const hex = (c: string | undefined) => (c ? (c.startsWith("#") ? c : `#${c}`) : undefined);

export function buildStateBar(item: Item, inputs: DetailsInputs): StateBarModel {
  const known = inputs.process ? (typeInfo(inputs.process, item.type)?.states ?? []) : [];
  const own = known.find((s) => sameName(s.name, item.state));
  // Removed states are offered only when the item is in one (scenario 4).
  const listed: { name: string; category: string; color?: string }[] = known.filter(
    (s) => s.category !== "Removed" || own?.category === "Removed",
  );
  // A state the metadata does not know: listed by name, no colour (scenario 5).
  if (!own) listed.push({ name: item.state, category: "Unknown" });
  const mode = inputs.settings.confirmStateMove;
  const states: StateOption[] = listed.map((s) => {
    const current = sameName(s.name, item.state);
    const color = hex(s.color);
    return {
      name: s.name,
      category: s.category,
      ...(color ? { color } : {}),
      current,
      confirm:
        !current &&
        (mode === "always" ||
          (mode === "completedOrRemoved" &&
            (s.category === "Completed" || s.category === "Removed"))),
      tooltip: current
        ? `#${item.id} is in ${s.name}`
        : `Move #${item.id} from ${item.state} to ${s.name}`,
    };
  });
  const bar: StateBarModel = { states };
  if (inputs.pending?.kind === "state") bar.writing = inputs.pending.to;
  if (inputs.error?.kind === "refused") bar.refused = inputs.error.message;
  if (inputs.error?.kind === "conflict") bar.conflict = true;
  return bar;
}
