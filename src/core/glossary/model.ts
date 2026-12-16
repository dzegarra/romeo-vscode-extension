// The Glossary model (030, plan "Data"): what the host sends to the page. Pure data.

import type { StateCategory } from "../answers";

export interface GlossaryField {
  label: string;
  referenceName: string;
  kind: string;
  picklist: boolean;
  required: boolean;
  group?: string;
  values?: string[];
}

export interface GlossaryType {
  name: string;
  referenceName?: string;
  color?: string;
  icon?: string;
  hidden: boolean;
  disabled: boolean;
  /** The process backlog behavior (053/FR-003): which backlog level the type is on. */
  behavior?: string;
  states: { name: string; category: StateCategory; color?: string; categoryOverridden?: true }[];
}

/** A backlog level's work item types by name, in process order; no `name` for the group without headings. */
export interface LevelGroup {
  name?: string;
  types: string[];
  /** The Bug types of the group: they get the note that their backlog is a team setting. */
  bugs: string[];
}

export type Section<T> = { state: "loading" } | { state: "error" } | { state: "ready"; items: T };

export interface GlossaryModel {
  project: string;
  /** The process and its parent; undefined: not known. */
  process?: { name: string; parent?: string };
  types: Section<GlossaryType[]>;
  /** The work item types grouped by backlog level (053/FR-003); undefined: one group, no headings. */
  groups?: LevelGroup[];
  fields: Record<string, Section<GlossaryField[]>>;
  tags: Section<string[]>;
  /** The names of the project's teams. */
  teams: Section<string[]>;
}
