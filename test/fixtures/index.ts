import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// Recorded, anonymized answers of the test organization (scripts/record-fixtures.mjs).

export const FIXTURES_DIR = dirname(fileURLToPath(import.meta.url));

export type ProjectSlug = 'basic' | 'agile' | 'scrum' | 'cmmi' | 'agile-custom' | 'scrum-custom' | 'basic-custom';

export const PROJECT_SLUGS: readonly ProjectSlug[] = [
  'basic',
  'agile',
  'scrum',
  'cmmi',
  'agile-custom',
  'scrum-custom',
  'basic-custom',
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

export interface Manifest {
  recordedOn: string;
  projects: ManifestProject[];
}

/** A recorded non-2xx answer. */
export interface ErrorAnswer {
  $status: number;
  $body: unknown;
}

export function isErrorAnswer(value: unknown): value is ErrorAnswer {
  return typeof value === 'object' && value !== null && '$status' in value;
}

/** Reads a fixture file by its path under test/fixtures (e.g. `agile/project.json`). */
export function loadFixture<T>(path: string): T {
  return JSON.parse(readFileSync(join(FIXTURES_DIR, path), 'utf8')) as T;
}

export function manifest(): Manifest {
  return loadFixture<Manifest>('manifest.json');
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
    return name.endsWith('.json') ? [relative(FIXTURES_DIR, full)] : [];
  });
}
