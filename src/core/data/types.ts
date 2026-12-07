import type { Relation } from "../links/model";

// Rows of the shared data layer (036, plan "Data"). Pure shapes: no vscode, no azdo.

export interface WorkItemRow {
  key: string; // `${org}:${id}`
  id: number;
  project: string;
  rev: number;
  fields: Record<string, unknown>;
  fieldsRead: Record<string, number>; // field ref → epoch ms read
  relations?: Relation[];
  relationsAt?: number;
}

export interface LinkRow {
  key: string; // `${org}:${source}:${type}:${target}`
  source: number;
  target: number;
  type: string;
}

export interface QueryRow {
  key: string;
  ids: number[];
  asOf: string;
}
