// The added fields on the timeline's rows (062/FR-003, FR-007): which work items the page draws, and their
// values. A row stands for the same work item as in `find.ts`: an item or Task row its own, a pull request row the
// Task it names. Pure; no field is named here.
import type { FilterValues } from "../find/filters";
import type { Section, TimelineModel, TimelineRow } from "./types";

type RowText = Pick<TimelineRow, "id" | "label" | "values">;

export interface DrawnItem {
  id: number;
  type: string;
}

const itemOf = ({ label }: RowText): DrawnItem | undefined => {
  const ref = label.ref.kind === "item" ? label.ref : label.linkedRef;
  return ref?.kind === "item" ? { id: ref.id, type: ref.type.name } : undefined;
};

/** The model with every row replaced, closed ones and Whole team's included. */
function mapRows(model: TimelineModel, map: <T extends RowText>(row: T) => T): TimelineModel {
  const row = (r: TimelineRow): TimelineRow => ({
    ...map(r),
    ...(r.children ? { children: r.children.map(row) } : {}),
    ...(r.inside ? { inside: r.inside.map(map) } : {}),
  });
  const sections = (list: Section[]): Section[] =>
    list.map((s) => ({ ...s, rows: s.rows.map(row) }));
  return {
    ...model,
    sections: sections(model.sections),
    personSections: model.personSections.map((p) => ({ ...p, sections: sections(p.sections) })),
  };
}

/** The work items of the rows, open or not, each once. */
export function drawnItems(model: TimelineModel): DrawnItem[] {
  const found = new Map<number, DrawnItem>();
  mapRows(model, (r) => {
    const item = itemOf(r);
    if (item) found.set(item.id, item);
    return r;
  });
  return [...found.values()];
}

/** The rows with `fields` and `lacks` of their work item added to their values. */
export function withFieldValues(
  model: TimelineModel,
  valuesOf: (item: DrawnItem) => Pick<FilterValues, "fields" | "lacks">,
): TimelineModel {
  return mapRows(model, (r) => {
    const item = itemOf(r);
    const added = item && valuesOf(item);
    return added && (added.fields || added.lacks) ? { ...r, values: { ...r.values, ...added } } : r;
  });
}
