import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

// Recorded, anonymized answers of the test organization (scripts/record-fixtures.mjs).

export const FIXTURES_DIR = dirname(fileURLToPath(import.meta.url));

export type ProjectSlug =
  | "basic"
  | "agile"
  | "scrum"
  | "cmmi"
  | "agile-custom"
  | "scrum-custom"
  | "basic-custom";

export const PROJECT_SLUGS: readonly ProjectSlug[] = [
  "basic",
  "agile",
  "scrum",
  "cmmi",
  "agile-custom",
  "scrum-custom",
  "basic-custom",
];

export interface ManifestTeam {
  slug: string;
  name: string;
  id: string;
  isDefault: boolean;
}

export interface ManifestProject {
  slug: ProjectSlug;
  name: string;
  id: string;
  templateTypeId: string;
  teams: ManifestTeam[];
}

/** What `record-fixtures --details` recorded for one project (spec 012). */
export interface ManifestDetails {
  /** The item whose updates are in `workitem-updates.json`. */
  updatesItemId: number;
  /** The first followed team, whose boards' card settings are recorded. */
  teamSlug: string;
  /** Backlog level ids: `teams/<teamSlug>/cardsettings-<id>.json`. */
  boards: string[];
  /** Type slugs: `type-fields/<slug>.json` and `type-rules/<slug>.json`. */
  types: string[];
}

export interface Manifest {
  recordedOn: string;
  projects: ManifestProject[];
  details?: { recordedOn: string; projects: Partial<Record<ProjectSlug, ManifestDetails>> };
}

/** A recorded non-2xx answer. */
export interface ErrorAnswer {
  $status: number;
  $body: unknown;
}

export function isErrorAnswer(value: unknown): value is ErrorAnswer {
  return typeof value === "object" && value !== null && "$status" in value;
}

/** Reads a fixture file by its path under test/fixtures (e.g. `agile/project.json`). */
export function loadFixture<T>(path: string): T {
  return JSON.parse(readFileSync(join(FIXTURES_DIR, path), "utf8")) as T;
}

export function manifest(): Manifest {
  return loadFixture<Manifest>("manifest.json");
}

export function projectFixture(slug: ProjectSlug): ManifestProject {
  const project = manifest().projects.find((p) => p.slug === slug);
  if (!project) throw new Error(`No fixture for project ${slug}`);
  return project;
}

/** Reads a fixture of one project: `projectAnswer('agile', 'workitems.json')`. */
export function projectAnswer<T>(slug: ProjectSlug, file: string): T {
  return loadFixture<T>(`${slug}/${file}`);
}

/** Reads a fixture of one team, by team name or slug: `teamAnswer('agile', 'Team C', 'iterations.json')`. */
export function teamAnswer<T>(slug: ProjectSlug, team: string, file: string): T | ErrorAnswer {
  const t = projectFixture(slug).teams.find((x) => x.name === team || x.slug === team);
  if (!t) throw new Error(`No team ${team} in fixture ${slug}`);
  return loadFixture<T | ErrorAnswer>(`${slug}/teams/${t.slug}/${file}`);
}

/** Every fixture file, relative to test/fixtures. */
export function allFixtureFiles(dir = FIXTURES_DIR): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return allFixtureFiles(full);
    return name.endsWith(".json") ? [relative(FIXTURES_DIR, full)] : [];
  });
}

/** What the details recording holds for one project. */
export function detailsFixture(slug: ProjectSlug): ManifestDetails {
  const d = manifest().details?.projects[slug];
  if (!d) throw new Error(`No details fixture for project ${slug}`);
  return d;
}

/** The updates of the recorded item: `workItemUpdatesAnswer('agile')` (API-WI-19). */
export function workItemUpdatesAnswer<T>(slug: ProjectSlug): T {
  return projectAnswer<T>(slug, "workitem-updates.json");
}

/** Card settings of a team's board, named by the backlog level's id (API-BOARD-9). */
export function cardSettingsAnswer<T>(
  slug: ProjectSlug,
  team: string,
  levelId: string,
): T | ErrorAnswer {
  return teamAnswer<T>(slug, team, `cardsettings-${levelId}.json`);
}

/** Fields of a type with `$expand=all` (API-PROCX-20): `typeFieldsAnswer('agile', 'user-story')`. */
export function typeFieldsAnswer<T>(slug: ProjectSlug, typeSlug: string): T {
  return projectAnswer<T>(slug, `type-fields/${typeSlug}.json`);
}

/** Process rules of a type (API-PROCX-20). */
export function typeRulesAnswer<T>(slug: ProjectSlug, typeSlug: string): T {
  return projectAnswer<T>(slug, `type-rules/${typeSlug}.json`);
}

/** Hand-written answers of the writes of spec 012 (API-WI-16/17/18), under `_org/writes/`. */
export type WriteFixture =
  | "state-move-200"
  | "state-move-412"
  | "rule-validation-400"
  | "child-create-200";

export function writeAnswer<T>(name: WriteFixture): T | ErrorAnswer {
  return loadFixture<T | ErrorAnswer>(`_org/writes/${name}.json`);
}
