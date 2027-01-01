// The chain of the hover card (018 FR-010): what an item waits for above it, what waits for it
// below it, each with its short sprint. Built from what each view already holds (no request).
// Red: a predecessor planned in a sprint that ends after the item's own sprint; amber: a line with
// no sprint. An item the view does not hold is its id only. Unknown means silent: no dates, no red.
// Pure: no "vscode", no React, no name of a process.

import type { Classified } from "../process/model";
import type { CardTeam } from "./models";
import { sprintShort } from "../timeline/sprintShort.ts";

export interface ChainSprint {
  name: string;
  /** `YYYY-MM-DD`; absent: no dates. */
  start?: string;
  finish?: string;
}

/** A linked item as a view holds it; only `id` when the view does not hold the item. */
export interface ChainDep {
  id: number;
  /** Absent: the view does not hold the item. */
  title?: string;
  /** `color` absent: the process does not give the type one. */
  type?: { name: string; color?: string; icon: string };
  state?: { name: string; category: Classified; color?: string };
  /** Absent for a held item: it has no sprint. */
  sprint?: ChainSprint;
  /** The team badge, only when two or more teams are followed. */
  team?: CardTeam;
}

export interface ChainInput {
  self: { id: number; title: string; sprint?: ChainSprint; team?: CardTeam };
  predecessors: readonly ChainDep[];
  successors: readonly ChainDep[];
}

export interface HoverChainLine {
  /** `up`: the item waits for it; `down`: it waits for the item; `self`: the item itself. */
  dir: "up" | "down" | "self";
  id: number;
  /** False: the view does not hold the item, so only its id is known. */
  held: boolean;
  title?: string;
  type?: ChainDep["type"];
  state?: ChainDep["state"];
  /** "I3", "none" (no sprint), or a dash (not known). */
  sprint: string;
  /** "Iteration 3", "no sprint", or a dash. */
  sprintName: string;
  tone?: "red" | "amber";
  team?: CardTeam;
}

export interface HoverChain {
  lines: HoverChainLine[];
  /** One sentence for each red line; the Release planner has one for them all (042/FR-012). */
  notes: string[];
  /** The line for the links left out of a long chain (042/FR-012). */
  more?: string;
}

const DASH = "–";
const day = (iso: string | undefined): string | undefined => iso?.slice(0, 10);
const closed = (c: Classified | undefined): boolean => c === "Completed" || c === "Removed";

function lineOf(dir: "up" | "down", dep: ChainDep, own: ChainSprint | undefined): HoverChainLine {
  if (dep.title === undefined)
    return { dir, id: dep.id, held: false, sprint: DASH, sprintName: DASH };
  const base = {
    dir,
    id: dep.id,
    held: true,
    title: dep.title,
    ...(dep.type ? { type: dep.type } : {}),
    ...(dep.state ? { state: dep.state } : {}),
    ...(dep.team ? { team: dep.team } : {}),
  };
  if (!dep.sprint) return { ...base, sprint: "none", sprintName: "no sprint", tone: "amber" };
  const theirs = day(dep.sprint.finish);
  const mine = day(own?.finish);
  const late =
    dir === "up" &&
    !closed(dep.state?.category) &&
    theirs !== undefined &&
    mine !== undefined &&
    theirs > mine;
  return {
    ...base,
    sprint: sprintShort(dep.sprint.name),
    sprintName: dep.sprint.name,
    ...(late ? { tone: "red" as const } : {}),
  };
}

/** The chain of an item, or undefined when it has no predecessor and no successor (no chain to draw). */
export function buildChain(input: ChainInput): HoverChain | undefined {
  const { self } = input;
  if (input.predecessors.length === 0 && input.successors.length === 0) return undefined;
  const byId = (a: ChainDep, b: ChainDep) => a.id - b.id;
  // Predecessors: the latest sprint first (the one planned last sits above), then by id.
  const endOf = (d: ChainDep) => day(d.sprint?.finish) ?? "";
  const up = [...input.predecessors]
    .sort((a, b) => endOf(b).localeCompare(endOf(a)) || byId(a, b))
    .map((d) => lineOf("up", d, self.sprint));
  const down = [...input.successors].sort(byId).map((d) => lineOf("down", d, self.sprint));
  const own: HoverChainLine = {
    dir: "self",
    id: self.id,
    held: true,
    title: self.title,
    sprint: self.sprint ? sprintShort(self.sprint.name) : "none",
    sprintName: self.sprint?.name ?? "no sprint",
    ...(self.team ? { team: self.team } : {}),
  };
  const lines = [...up, own, ...down];
  const notes = up
    .filter((l) => l.tone === "red")
    .map((l) => `#${l.id} is planned in ${l.sprintName}, after this item’s sprint`);
  return { lines, notes };
}
