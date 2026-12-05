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
  level?: string;
  hidden: boolean;
  disabled: boolean;
  states: { name: string; category: StateCategory; color?: string }[];
}

export interface BoardColumn {
  name: string;
  kind: "incoming" | "inProgress" | "outgoing";
  split: boolean;
  states: Record<string, string>;
}

export interface BoardBlock {
  team: string;
  board: string;
  columns?: BoardColumn[];
  error?: true;
}

export type Section<T> = { state: "loading" } | { state: "error" } | { state: "ready"; items: T };

export interface GlossaryModel {
  project: string;
  types: Section<GlossaryType[]>;
  /** The type the Fields section shows. */
  chosen?: string;
  fields: Record<string, Section<GlossaryField[]>>;
  boards: Section<BoardBlock[]> | { state: "noTeams" };
  tags: Section<string[]>;
  /** The followed teams' names: the keys of `romeo-azdo.teams.colors`. */
  teams: Section<string[]> | { state: "noTeams" };
}
