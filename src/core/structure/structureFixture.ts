// Test helper: the structure inputs from the recorded fixtures of one process (core/planner/fixtures/<slug>).
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { IterationNode } from "../answers";
import type { TeamFieldValues, TeamIteration, TeamSettings } from "../answers";
import type { TeamInput } from "./teams";

const dir = join(dirname(fileURLToPath(import.meta.url)), "../planner/fixtures");
const read = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;

export interface StructureFixture {
  tree: IterationNode;
  areaTree: IterationNode;
  teams: TeamInput[];
}

/** `yours`: names of the teams the user belongs to. */
export function structureFixture(slug: string, yours: string[] = []): StructureFixture {
  const root = join(dir, slug);
  const names = read<{ value: { name: string }[] }>(join(root, "teams.json")).value.map(
    (t) => t.name,
  );
  const teams: TeamInput[] = [];
  for (const folder of readdirSync(join(root, "teams")).sort()) {
    const base = join(root, "teams", folder);
    const name =
      names.find((n) => n.toLowerCase().replace(/[^a-z0-9]+/g, "-") === folder) ?? folder;
    teams.push({
      id: folder,
      name,
      yours: yours.includes(name),
      reads: {
        ok: true,
        settings: read<TeamSettings>(join(base, "teamsettings.json")),
        fieldValues: read<TeamFieldValues>(join(base, "teamfieldvalues.json")),
        iterations: read<{ value: TeamIteration[] }>(join(base, "iterations.json")).value,
      },
    });
  }
  return {
    tree: read(join(root, "iteration-tree.json")),
    areaTree: read(join(root, "area-tree.json")),
    teams,
  };
}
