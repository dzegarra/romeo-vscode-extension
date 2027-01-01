// Find on the Sprint timeline (042/FR-001, FR-018, FR-019): which rows match, which headers stay lit, and what must
// open for one row. Pure: it reads the model the page holds and opens nothing.
import { matcher } from "../find/query.ts";
import type { PersonSection, Section, TimelineModel, TimelineRow } from "./types.ts";

type Model = Pick<TimelineModel, "scope" | "sections" | "personSections">;

/** What is around a row: Whole team's person, the section, and the item around a Task or pull request row. */
export interface TimelineRowPath {
  person?: string;
  section: Section["id"];
  parent?: string;
}

export interface TimelineFind {
  /** Row ids. A person's rows carry the person in their id, so the same item under two people is two matches. */
  hits: ReadonlySet<string>;
  /** The hits, the items around them and the sections (`sectionToken`) that hold them: everything else fades. */
  lit: ReadonlySet<string>;
  /** The hits from the top, closed and folded ones included: Up and Down walk them. */
  targets: readonly { token: string }[];
}

export const sectionToken = (person: string | undefined, section: Section["id"]): string =>
  `section:${person ?? ""}:${section}`;

type RowText = Pick<TimelineRow, "id" | "label">;

/** The people drawn: Whole team's, else none (Mine draws the sections alone). */
function people(model: Model): readonly PersonSection[] {
  return model.scope === "team" ? model.personSections : [];
}

interface Found {
  row: RowText;
  /** A work item's own row: the person's name finds it. */
  item: boolean;
  path: TimelineRowPath;
  name: string | undefined;
}

/** Every row of the page from the top: each item's row, then its pull requests and Tasks, open or not. */
function* walkRows(model: Model): Generator<Found> {
  const persons = people(model);
  const groups: { person?: PersonSection; sections: Section[] }[] = persons.length
    ? persons.map((person) => ({ person, sections: person.sections }))
    : [{ sections: model.sections }];
  for (const { person, sections } of groups) {
    for (const section of sections) {
      const path: TimelineRowPath = {
        ...(person ? { person: person.id } : {}),
        section: section.id,
      };
      for (const row of section.rows) {
        yield { row, item: row.kind === "item", path, name: person?.name };
        for (const child of row.children ?? row.inside ?? [])
          yield { row: child, item: false, path: { ...path, parent: row.id }, name: undefined };
      }
    }
  }
}

/** The row's own badge, and the Task a pull request row names: a Task with a pull request has no row of its own. */
function matches(
  test: NonNullable<ReturnType<typeof matcher>>,
  { row, item, name }: Found,
): boolean {
  const { ref, title, linkedRef, subtitle, hover } = row.label;
  const person = hover?.assignee?.name;
  return (
    test({ id: ref.id, title, ...(person ? { person } : {}) }) ||
    (linkedRef !== undefined &&
      test({ id: linkedRef.id, ...(subtitle ? { title: subtitle } : {}) })) ||
    (item && name !== undefined && test({ person: name }))
  );
}

/** Undefined while the query does not search (under 2 characters). */
export function findRows(model: Model, query: string): TimelineFind | undefined {
  const test = matcher(query);
  if (!test) return undefined;
  const hits = new Set<string>();
  const lit = new Set<string>();
  for (const found of walkRows(model)) {
    if (!matches(test, found)) continue;
    const { row, path } = found;
    hits.add(row.id);
    lit.add(row.id);
    lit.add(sectionToken(path.person, path.section));
    if (path.parent) lit.add(path.parent);
  }
  return { hits, lit, targets: [...hits].map((token) => ({ token })) };
}

/** Where the row is; the first place when it is drawn twice. Undefined when the page does not hold it. */
export function pathTo(model: Model, id: string): TimelineRowPath | undefined {
  for (const { row, path } of walkRows(model)) if (row.id === id) return path;
  return undefined;
}
