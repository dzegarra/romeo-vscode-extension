#!/usr/bin/env node
// Seeds repositories, pipelines, policies and pull requests on the test organization, so the
// scenarios of 010 (and 007–009) hold on real data (specs/010-sidebar/research.md R10).
//
//   npm run seed:pull-requests -- --part 1 [--dry-run]
//   npm run seed:pull-requests -- --part 2 [--dry-run]
//
// Part 1 uses AZURE_DEVOPS_EXT_PAT (the owner). Part 2 also uses AZURE_DEVOPS_EXT_PAT_2, the
// second identity, for the reviewer's writes. Both are read from .env into this process only.
//
// Rules (constitution VII):
// - Only https://dzegarra.visualstudio.com (dev.azure.com/dzegarra) is accepted.
// - A token is never printed: errors show the method, a shortened URL and the status only.
// - Every write is idempotent, keyed by branch name: a second run changes nothing.
//
// This file is the frame (010 T003). The scenarios of part 1 and part 2 are T033 and T035.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ALLOWED_ORG = "https://dzegarra.visualstudio.com";
const BASE = "https://dev.azure.com/dzegarra";

/** The five projects the scenarios run on (Basic, Agile, Scrum, CMMI, Custom). */
export const PROJECTS = [
  { slug: "basic", name: "My basic project" },
  { slug: "agile", name: "My Agile Project", repository: "playground" },
  { slug: "scrum", name: "My Scrum project" },
  { slug: "cmmi", name: "My CMMI project" },
  { slug: "agile-custom", name: "My Custom project" },
];

function readEnvFile() {
  let text;
  try {
    text = readFileSync(join(ROOT, ".env"), "utf8");
  } catch {
    throw new Error("No .env file: copy .env.example to .env and fill in the tokens.");
  }
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

function parseArgs(argv) {
  const args = { part: undefined, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") args.dryRun = true;
    else if (a === "--part") args.part = argv[++i];
    else if (a.startsWith("--part=")) args.part = a.slice("--part=".length);
    else throw new Error(`Unknown argument: ${a}`);
  }
  if (args.part !== "1" && args.part !== "2") throw new Error("Pass --part 1 or --part 2.");
  return args;
}

/** Refuses any organization but the test one, whatever the environment says. */
function checkOrganization() {
  const org = (process.env.AZURE_DEVOPS_ORG_URL ?? ALLOWED_ORG).replace(/\/+$/, "").toLowerCase();
  const name = process.env.AZURE_DEVOPS_ORG?.toLowerCase();
  if (org !== ALLOWED_ORG || (name !== undefined && name !== "dzegarra"))
    throw new Error(`Refusing to write: only ${ALLOWED_ORG} may be seeded.`);
}

function authOf(variable) {
  const pat = process.env[variable];
  if (!pat) throw new Error(`${variable} is empty in .env.`);
  return "Basic " + Buffer.from(":" + pat).toString("base64");
}

/** The URL as errors show it: no query string, long ids cut. */
const shortUrl = (url) =>
  url.origin +
  url.pathname
    .split("/")
    .map((p) => (p.length > 24 ? p.slice(0, 8) + "…" : p))
    .join("/");

export function client({ auth, dryRun }) {
  let writes = 0;
  /**
   * One request. GETs always run; writes are only logged with --dry-run. Non-2xx throws an error
   * naming the method, the short URL and the status, never a header or a body.
   */
  async function call(method, path, { body, version = "7.1", allow404 = false } = {}) {
    const url = new URL(path.startsWith("http") ? path : BASE + path);
    if (!url.searchParams.has("api-version")) url.searchParams.set("api-version", version);
    if (!url.href.startsWith(BASE + "/")) throw new Error(`Refusing ${method} ${shortUrl(url)}`);
    if (method !== "GET") {
      writes++;
      if (dryRun) {
        console.log(`[dry-run] ${method} ${shortUrl(url)}`);
        return undefined;
      }
    }
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: auth,
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    if (allow404 && res.status === 404) return undefined;
    if (!res.ok) throw new Error(`${method} ${shortUrl(url)} → ${res.status}`);
    const text = await res.text();
    return text ? JSON.parse(text) : undefined;
  }
  return { call, writes: () => writes };
}

/**
 * Runs `create` only when `find` returns nothing: the idempotence rule, keyed by branch name.
 * Returns what exists or what was created.
 */
export async function ensure(label, find, create) {
  const existing = await find();
  if (existing) {
    console.log(`= ${label}`);
    return existing;
  }
  console.log(`+ ${label}`);
  return create();
}

async function part1(_owner, _ctx) {
  // T033: repository, pipeline, policies and the owner's pull requests in each project.
  throw new Error("Part 1 is not implemented yet (010 T033).");
}

async function part2(_owner, _reviewer, _ctx) {
  // T035: the reviewer's pull requests and votes in each project.
  throw new Error("Part 2 is not implemented yet (010 T035).");
}

async function main() {
  readEnvFile();
  const args = parseArgs(process.argv.slice(2));
  checkOrganization();
  const owner = client({ auth: authOf("AZURE_DEVOPS_EXT_PAT"), dryRun: args.dryRun });
  const ctx = { projects: PROJECTS, dryRun: args.dryRun };
  if (args.part === "1") await part1(owner, ctx);
  else {
    const reviewer = client({ auth: authOf("AZURE_DEVOPS_EXT_PAT_2"), dryRun: args.dryRun });
    await part2(owner, reviewer, ctx);
  }
  console.log(`Done${args.dryRun ? " (dry run)" : ""}.`);
}

main().catch((e) => {
  // The message is ours (method, short URL, status), never a token.
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
});
