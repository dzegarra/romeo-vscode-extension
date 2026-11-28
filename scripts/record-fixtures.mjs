#!/usr/bin/env node
// Records the read answers of the test organization as test fixtures, with every
// identity, e-mail and display name replaced by a placeholder.
//
//   npm run record-fixtures
//   npm run record-fixtures -- --pull-requests   (only test/fixtures/<project>/pullRequests/)
//   npm run record-fixtures -- --details         (only what spec 012 reads: item updates, card
//                                                 settings, type fields and rules)
//   npm run record-fixtures -- --team           (only each project's default team: members,
//                                                 capacity of the current sprint, its team days
//                                                 off; spec 015)
//   npm run record-fixtures -- --layouts         (only test/fixtures/<project>/type-layout/: the
//                                                 form layout of the requirement type)
//
// Reads AZURE_DEVOPS_EXT_PAT (and optionally AZURE_DEVOPS_ORG, default the test
// organization) from .env. The token is only placed in the Authorization header:
// it is never printed, logged or written.
//
// Output: test/fixtures/<project-slug>/... and test/fixtures/_org/..., plus
// test/fixtures/manifest.json. Only GET requests and read-only POSTs (wiql,
// workitemsbatch) are sent.

import { readFileSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "test", "fixtures");

const PROJECTS = [
  { slug: "basic", name: "My basic project" },
  { slug: "agile", name: "My Agile Project" },
  { slug: "scrum", name: "My Scrum project" },
  { slug: "cmmi", name: "My CMMI project" },
  { slug: "agile-custom", name: "My Custom project" },
  { slug: "scrum-custom", name: "My Scrum Custom project" },
  { slug: "basic-custom", name: "My Basic Custom project" },
];

const FAKE_ORG = "example-org";

function readEnv() {
  const env = {};
  let text;
  try {
    text = readFileSync(join(ROOT, ".env"), "utf8");
  } catch {
    throw new Error("No .env file: copy .env.example to .env and fill in AZURE_DEVOPS_EXT_PAT.");
  }
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  if (!env.AZURE_DEVOPS_EXT_PAT) throw new Error("AZURE_DEVOPS_EXT_PAT is empty in .env.");
  return env;
}

const env = readEnv();
const ORG = env.AZURE_DEVOPS_ORG || "dzegarra";
const BASE = `https://dev.azure.com/${ORG}`;
const AUTH = "Basic " + Buffer.from(":" + env.AZURE_DEVOPS_EXT_PAT).toString("base64");

let requests = 0;

/** One request; non-2xx answers are kept as `{ $status, $body }` so tests can use them too. */
async function call(method, path, { body, version = "7.1" } = {}) {
  const url = new URL(path.startsWith("http") ? path : BASE + path);
  if (!url.searchParams.has("api-version")) url.searchParams.set("api-version", version);
  requests++;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: AUTH,
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let parsed;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = { text: text.slice(0, 500) };
  }
  if (res.status === 401 || res.status === 203) {
    throw new Error(
      `The token was refused (HTTP ${res.status}). Check AZURE_DEVOPS_EXT_PAT in .env.`,
    );
  }
  if (!res.ok) {
    console.warn(`  ${method} ${url.pathname} → ${res.status}`);
    return { $status: res.status, $body: parsed };
  }
  return parsed;
}

const get = (path, opts) => call("GET", path, opts);
const enc = encodeURIComponent;
const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

async function batch(ids, extra) {
  const value = [];
  for (let i = 0; i < ids.length; i += 200) {
    const ans = await call("POST", "/_apis/wit/workitemsbatch", {
      body: { ids: ids.slice(i, i + 200), errorPolicy: "omit", ...extra },
    });
    value.push(...(ans.value ?? []).filter(Boolean));
  }
  return { count: value.length, value };
}

// ---------------------------------------------------------------- recording

const files = new Map(); // relative path → answer

async function recordProject(p) {
  const P = `/${enc(p.name)}`;
  const project = await get(`/_apis/projects/${enc(p.name)}?includeCapabilities=true`);
  files.set(`${p.slug}/project.json`, project);
  const templateTypeId = project.capabilities?.processTemplate?.templateTypeId;

  const processTypes = await get(
    `/_apis/work/processes/${templateTypeId}/workitemtypes?$expand=states,behaviors`,
  );
  files.set(`${p.slug}/process-workitemtypes.json`, processTypes);
  files.set(
    `${p.slug}/workitemtypecategories.json`,
    await get(`${P}/_apis/wit/workitemtypecategories`),
  );
  for (const t of processTypes.value ?? []) {
    files.set(
      `${p.slug}/type-states/${slugify(t.name)}.json`,
      await get(`${P}/_apis/wit/workitemtypes/${enc(t.name)}/states`),
    );
  }

  const teams = await get(`/_apis/projects/${enc(p.name)}/teams?$top=200`);
  files.set(`${p.slug}/teams.json`, teams);
  const teamEntries = [];
  for (const team of teams.value ?? []) {
    const tslug = slugify(team.name);
    const T = `${P}/${enc(team.name)}`;
    const dir = `${p.slug}/teams/${tslug}`;
    files.set(
      `${dir}/backlogconfiguration.json`,
      await get(`${T}/_apis/work/backlogconfiguration`),
    );
    files.set(`${dir}/teamsettings.json`, await get(`${T}/_apis/work/teamsettings`));
    files.set(
      `${dir}/teamfieldvalues.json`,
      await get(`${T}/_apis/work/teamsettings/teamfieldvalues`),
    );
    const iterations = await get(`${T}/_apis/work/teamsettings/iterations`);
    files.set(`${dir}/iterations.json`, iterations);
    const current = (iterations.value ?? []).find((i) => i.attributes?.timeFrame === "current");
    if (current) {
      files.set(
        `${dir}/teamdaysoff-current.json`,
        await get(`${T}/_apis/work/teamsettings/iterations/${current.id}/teamdaysoff`),
      );
    }
    teamEntries.push({
      slug: tslug,
      name: team.name,
      id: team.id,
      isDefault: team.id === project.defaultTeam?.id,
    });
  }

  // Every work item of the project, with relations (the 004 query reads a subset of these).
  const all = await call("POST", `${P}/_apis/wit/wiql?timePrecision=true`, {
    body: {
      query:
        "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project ORDER BY [System.Id]",
    },
  });
  const ids = (all.workItems ?? []).map((w) => w.id);
  files.set(`${p.slug}/workitems.json`, await batch(ids, { $expand: "relations" }));

  return {
    slug: p.slug,
    name: p.name,
    id: project.id,
    templateTypeId,
    teams: teamEntries,
  };
}

// ---------------------------------------------------------------- pull requests (010 T036)

/** The projects whose repositories the seed of 010 fills (scripts/seed-pull-requests.mjs). */
const PR_PROJECTS = ["basic", "agile", "scrum", "cmmi", "agile-custom"];

/**
 * Per repository: every pull request (any status), and per pull request what the read slices of
 * 007–009 use: linked work items, policy evaluations (API-PR-3), its builds (API-BLD-2) and
 * threads (009/FR-002); plus the branches (API-GIT-2).
 */
async function recordPullRequests(p) {
  const P = `/${enc(p.name)}`;
  const project = await get(`/_apis/projects/${enc(p.name)}`);
  const repos = (await get(`${P}/_apis/git/repositories`)).value ?? [];
  for (const repo of repos) {
    const dir = `${p.slug}/pullRequests/${slugify(repo.name)}`;
    const R = `${P}/_apis/git/repositories/${repo.id}`;
    files.set(`${dir}/refs.json`, await get(`${R}/refs?filter=heads/`));
    const all = await get(`${R}/pullrequests?searchCriteria.status=all&$top=200`);
    files.set(`${dir}/pullrequests-all.json`, all);
    files.set(
      `${dir}/pullrequests-active.json`,
      await get(`${R}/pullrequests?searchCriteria.status=active&$top=200`),
    );
    for (const pr of all.value ?? []) {
      const id = pr.pullRequestId;
      const base = `${dir}/${id}`;
      files.set(`${base}/workitems.json`, await get(`${R}/pullrequests/${id}/workitems`));
      files.set(`${base}/threads.json`, await get(`${R}/pullrequests/${id}/threads`));
      files.set(
        `${base}/policy-evaluations.json`,
        await get(
          `${P}/_apis/policy/evaluations?artifactId=${enc(`vstfs:///CodeReview/CodeReviewId/${project.id}/${id}`)}`,
          { version: "7.1-preview.1" },
        ),
      );
      files.set(
        `${base}/builds.json`,
        await get(`${P}/_apis/build/builds?branchName=${enc(`refs/pull/${id}/merge`)}`),
      );
    }
  }
}

async function recordPullRequestsOnly() {
  console.log(`Recording pull requests from ${ORG} (the token is not shown).`);
  // Read first, so the signed-in user is "User 1" here as in the full recording.
  files.set(
    "_org/connectionData.json",
    await get("/_apis/connectionData", { version: "7.1-preview" }),
  );
  for (const p of PROJECTS.filter((x) => PR_PROJECTS.includes(x.slug))) {
    console.log(`- ${p.name}`);
    await recordPullRequests(p);
  }
  files.delete("_org/connectionData.json"); // only read for the identity order
  const anonymize = buildAnonymizer([
    await get("/_apis/connectionData", { version: "7.1-preview" }),
    ...files.values(),
  ]);
  for (const p of PR_PROJECTS)
    rmSync(join(OUT, p, "pullRequests"), { recursive: true, force: true });
  for (const [rel, value] of files) {
    const path = join(OUT, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, anonymize(JSON.stringify(value, null, 2)) + "\n");
  }
  console.log(`Done: ${files.size} files, ${requests} requests.`);
}

// ---------------------------------------------------------------- work item details (012 T007)

/** The projects the details panel is checked on (the four system processes). */
const DETAILS_PROJECTS = ["basic", "agile", "scrum", "cmmi"];

const hasPrLink = (u) =>
  (u.relations?.added ?? []).some((r) => String(r.url ?? "").includes("PullRequestId"));
const hasStateChange = (u) => Boolean(u.fields?.["System.State"]);

/**
 * Per project (GET only): the updates of one item with a state change and a pull request link
 * (else the item with most updates), the card settings of the first followed team's boards of
 * the requirement level and of one portfolio level (the board is the backlog level's id), and
 * the fields and process rules of the requirement type and of the bug type (by category).
 */
async function recordDetails(p, myTeams, report) {
  const P = `/${enc(p.name)}`;
  const project = await get(`/_apis/projects/${enc(p.name)}?includeCapabilities=true`);
  const processId = project.capabilities?.processTemplate?.templateTypeId;

  // Updates: look at every item of the project (a handful).
  const all = await call("POST", `${P}/_apis/wit/wiql?timePrecision=true`, {
    body: {
      query:
        "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project ORDER BY [System.Id]",
    },
  });
  let best = null;
  for (const w of all.workItems ?? []) {
    const ups = (await get(`${P}/_apis/wit/workItems/${w.id}/updates?$top=200`)).value ?? [];
    const both = ups.some(hasPrLink) && ups.some(hasStateChange);
    const score = (both ? 1000 : 0) + ups.length;
    if (!best || score > best.score) best = { id: w.id, ups, both, score };
  }
  if (best) {
    files.set(`${p.slug}/workitem-updates.json`, {
      count: best.ups.length,
      value: best.ups,
    });
    report.push(
      `${p.slug}: updates of item ${best.id}` +
        (best.both ? " (state change and PR link)" : " (NO item has both: most updates)"),
    );
  }

  // Card settings: the first followed team of the project.
  const mine = myTeams.filter((t) => t.projectName === p.name || t.projectId === project.id);
  const team = mine[0] ?? (await get(`/_apis/projects/${enc(p.name)}/teams?$top=1`)).value?.[0];
  if (team) {
    const T = `${P}/${enc(team.name)}`;
    const dir = `${p.slug}/teams/${slugify(team.name)}`;
    const config = await get(`${T}/_apis/work/backlogconfiguration`);
    const levels = [config.requirementBacklog, config.portfolioBacklogs?.[0]].filter(Boolean);
    for (const level of levels) {
      let ans = await get(`${T}/_apis/work/boards/${enc(level.id)}/cardsettings`);
      let used = "id";
      if (ans.$status) {
        const byName = await get(`${T}/_apis/work/boards/${enc(level.name)}/cardsettings`);
        if (!byName.$status) {
          ans = byName;
          used = "name";
        }
      }
      files.set(`${dir}/cardsettings-${level.id}.json`, ans);
      report.push(
        `${p.slug}: board ${level.id} -> ` +
          (ans.$status ? `FAILED ${ans.$status}` : `ok by ${used}`),
      );
    }
  }

  // Types by category: the requirement type and the bug type (none when Basic's bug is its issue).
  const cats = (await get(`${P}/_apis/wit/workitemtypecategories`)).value ?? [];
  const firstOf = (ref) => cats.find((c) => c.referenceName === ref)?.workItemTypes?.[0]?.name;
  const requirement = firstOf("Microsoft.RequirementCategory");
  const bug = firstOf("Microsoft.BugCategory");
  const types = [requirement, bug && bug !== requirement ? bug : undefined].filter(Boolean);
  const processTypes = (await get(`/_apis/work/processes/${processId}/workitemtypes`)).value ?? [];
  for (const name of types) {
    files.set(
      `${p.slug}/type-fields/${slugify(name)}.json`,
      await get(`${P}/_apis/wit/workitemtypes/${enc(name)}/fields?$expand=all`),
    );
    const ref = processTypes.find((t) => t.name === name)?.referenceName;
    if (ref) {
      files.set(
        `${p.slug}/type-rules/${slugify(name)}.json`,
        await get(`/_apis/work/processes/${processId}/workitemtypes/${enc(ref)}/rules`),
      );
    }
  }
  report.push(`${p.slug}: types ${types.join(", ")}`);
}

async function recordDetailsOnly() {
  console.log(`Recording work item details from ${ORG} (the token is not shown).`);
  // Read first, so the signed-in user is "User 1" here as in the full recording.
  const connection = await get("/_apis/connectionData", {
    version: "7.1-preview",
  });
  const myTeams =
    (
      await get("/_apis/teams?$mine=true&$top=200", {
        version: "7.1-preview.3",
      })
    ).value ?? [];
  const report = [];
  for (const p of PROJECTS.filter((x) => DETAILS_PROJECTS.includes(x.slug))) {
    console.log(`- ${p.name}`);
    await recordDetails(p, myTeams, report);
  }
  const anonymize = buildAnonymizer([connection, ...files.values()]);
  for (const [rel, value] of files) {
    const path = join(OUT, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, anonymize(JSON.stringify(value, null, 2)) + "\n");
  }
  console.log(report.join("\n"));
  console.log(`Done: ${files.size} files, ${requests} requests.`);
}

// ---------------------------------------------------------------- type form layout (012)

/**
 * The form layout of the requirement type, per project (GET only). The process layout endpoint
 * (`work/processes/{id}/workItemTypes/{ref}/layout`) answers 400 VS403115 for every system type,
 * so the fixture of a system project is the project's type (`{project}/_apis/wit/workitemtypes/{type}`,
 * which carries the `xmlForm`). The inherited projects also get the layout endpoint's answer for
 * their customized type (`<type>.json`), and its 400 for a locked system type (`<type>-locked.json`).
 */
const LAYOUT_PROJECTS = [
  "basic",
  "agile",
  "scrum",
  "cmmi",
  "agile-custom",
  "scrum-custom",
  "basic-custom",
];

async function recordLayouts(p, report) {
  const P = `/${enc(p.name)}`;
  const project = await get(`/_apis/projects/${enc(p.name)}?includeCapabilities=true`);
  const processId = project.capabilities?.processTemplate?.templateTypeId;
  const cats = (await get(`${P}/_apis/wit/workitemtypecategories`)).value ?? [];
  const name = cats.find((c) => c.referenceName === "Microsoft.RequirementCategory")
    ?.workItemTypes?.[0]?.name;
  if (!name) return;
  const type = await get(`${P}/_apis/wit/workitemtypes/${enc(name)}`);
  files.set(`${p.slug}/type-layout/${slugify(name)}-xmlform.json`, type);
  report.push(`${p.slug}: ${name} xmlForm ${String(type.xmlForm ?? "").length} chars`);

  const processTypes = (await get(`/_apis/work/processes/${processId}/workitemtypes`)).value ?? [];
  const inherited = processTypes.find((t) => t.name === name && t.customization !== "system");
  if (inherited) {
    const ans = await get(
      `/_apis/work/processes/${processId}/workItemTypes/${enc(inherited.referenceName)}/layout`,
    );
    files.set(`${p.slug}/type-layout/${slugify(name)}.json`, ans);
    const locked = processTypes.find((t) => t.customization === "system");
    if (locked) {
      files.set(
        `${p.slug}/type-layout/${slugify(locked.name)}-locked.json`,
        await get(
          `/_apis/work/processes/${processId}/workItemTypes/${enc(locked.referenceName)}/layout`,
        ),
      );
    }
    report.push(`${p.slug}: layout endpoint ${inherited.referenceName} -> ${ans.$status ?? "ok"}`);
  } else {
    const ans = await get(
      `/_apis/work/processes/${processId}/workItemTypes/${enc(processTypes.find((t) => t.name === name)?.referenceName ?? "")}/layout`,
    );
    files.set(`${p.slug}/type-layout/${slugify(name)}.json`, ans);
    report.push(`${p.slug}: layout endpoint (system type) -> ${ans.$status ?? "ok"}`);
  }
}

async function recordLayoutsOnly() {
  console.log(`Recording type form layouts from ${ORG} (the token is not shown).`);
  const connection = await get("/_apis/connectionData", {
    version: "7.1-preview",
  });
  const report = [];
  for (const p of PROJECTS.filter((x) => LAYOUT_PROJECTS.includes(x.slug))) {
    console.log(`- ${p.name}`);
    await recordLayouts(p, report);
  }
  const anonymize = buildAnonymizer([connection, ...files.values()]);
  for (const [rel, value] of files) {
    const path = join(OUT, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, anonymize(JSON.stringify(value, null, 2)) + "\n");
  }
  console.log(report.join("\n"));
  console.log(`Done: ${files.size} files, ${requests} requests.`);
}

// ---------------------------------------------------------------- team members and capacity (015)

/** Members, Capacity and team days off of the current sprint of each project's default team (GET only). */
async function recordTeamOnly() {
  console.log(`Recording team members and capacity from ${ORG} (the token is not shown).`);
  const connection = await get("/_apis/connectionData", {
    version: "7.1-preview",
  });
  const report = [];
  const dirs = [];
  for (const p of PROJECTS) {
    const project = await get(`/_apis/projects/${enc(p.name)}`);
    const team = project.defaultTeam;
    if (!team?.id) continue;
    const slug = slugify(team.name);
    const dir = `${p.slug}/teams/${slug}`;
    const T = `/${enc(p.name)}/${team.id}`;
    files.set(
      `${dir}/members.json`,
      await get(`/_apis/projects/${enc(p.name)}/teams/${team.id}/members`),
    );
    const iterations = await get(`${T}/_apis/work/teamsettings/iterations`);
    const current = (iterations.value ?? []).find((i) => i.attributes?.timeFrame === "current");
    if (current) {
      const base = `${T}/_apis/work/teamsettings/iterations/${current.id}`;
      files.set(`${dir}/capacities-current.json`, await get(`${base}/capacities`));
      files.set(`${dir}/teamdaysoff-sprint.json`, await get(`${base}/teamdaysoff`));
    }
    dirs.push(dir);
    report.push(
      `${p.slug}: ${slug}${current ? ` (current ${current.name})` : " (no current sprint)"}`,
    );
  }
  const anonymize = buildAnonymizer([connection, ...files.values()]);
  for (const [rel, value] of files) {
    const path = join(OUT, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, anonymize(JSON.stringify(value, null, 2)) + "\n");
  }
  console.log(report.join("\n"));
  console.log(`Done: ${files.size} files, ${requests} requests.`);
}

async function main() {
  if (process.argv.includes("--team")) return recordTeamOnly();
  if (process.argv.includes("--layouts")) return recordLayoutsOnly();
  if (process.argv.includes("--pull-requests")) return recordPullRequestsOnly();
  if (process.argv.includes("--details")) return recordDetailsOnly();
  console.log(`Recording fixtures from ${ORG} (the token is not shown).`);
  files.set(
    "_org/connectionData.json",
    await get("/_apis/connectionData", { version: "7.1-preview" }),
  );
  files.set(
    "_org/myTeams.json",
    await get("/_apis/teams?$mine=true&$top=200", { version: "7.1-preview.3" }),
  );
  files.set("_org/projects.json", await get("/_apis/projects?$top=200"));
  files.set("_org/processes.json", await get("/_apis/work/processes"));

  const manifest = {
    recordedOn: new Date().toISOString().slice(0, 10),
    projects: [],
  };
  for (const p of PROJECTS) {
    console.log(`- ${p.name}`);
    manifest.projects.push(await recordProject(p));
    if (PR_PROJECTS.includes(p.slug)) await recordPullRequests(p);
  }
  files.set("manifest.json", manifest);

  const anonymize = buildAnonymizer([...files.values()]);
  rmSync(OUT, { recursive: true, force: true });
  for (const [rel, value] of files) {
    const path = join(OUT, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, anonymize(JSON.stringify(value, null, 2)) + "\n");
  }
  console.log(`Done: ${files.size} files, ${requests} requests.`);
}

// ---------------------------------------------------------------- anonymizing

/**
 * Collects every identity seen in the answers, then replaces their names, sign-in
 * names, e-mails, ids and descriptors with stable placeholders (user-1, User 1,
 * user-1@example.test), and the organization name with `example-org`.
 */
function buildAnonymizer(answers) {
  const people = new Map(); // key (id or uniqueName) → index
  const replacements = new Map(); // original string → placeholder

  const personIndex = (key) => {
    if (!people.has(key)) people.set(key, people.size + 1);
    return people.get(key);
  };
  const fakeGuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const add = (from, to) => {
    if (typeof from === "string" && from.length > 2 && !replacements.has(from))
      replacements.set(from, to);
  };

  const visit = (v) => {
    if (Array.isArray(v)) return v.forEach(visit);
    if (!v || typeof v !== "object") return;
    const isIdentity =
      typeof v.displayName === "string" &&
      (typeof v.uniqueName === "string" || typeof v.descriptor === "string" || "imageUrl" in v);
    const isAuthUser = typeof v.providerDisplayName === "string";
    if ((isIdentity && !("defaultTeam" in v) && !("projectId" in v)) || isAuthUser) {
      const key = v.id ?? v.uniqueName ?? v.descriptor;
      const n = personIndex(key);
      add(v.uniqueName, `user-${n}@example.test`);
      add(v.properties?.Account?.$value, `user-${n}@example.test`);
      add(v.displayName ?? v.providerDisplayName, `User ${n}`);
      add(v.providerDisplayName, `User ${n}`);
      add(v.customDisplayName, `User ${n}`);
      if (typeof v.id === "string") add(v.id, fakeGuid(n));
      add(v.descriptor, `user.descriptor-${n}`);
      add(v.subjectDescriptor, `user.subject-${n}`);
    }
    Object.values(v).forEach(visit);
  };
  answers.forEach(visit);

  const pairs = [...replacements].sort((a, b) => b[0].length - a[0].length);
  const escapeJson = (s) => JSON.stringify(s).slice(1, -1);
  const reEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  return (text) => {
    let out = text;
    for (const [from, to] of pairs) {
      out = out.split(escapeJson(from)).join(escapeJson(to));
      out = out.split(encodeURIComponent(from)).join(encodeURIComponent(to));
    }
    out = out
      .replace(
        new RegExp(`https://${reEscape(ORG)}\\.visualstudio\\.com`, "gi"),
        `https://${FAKE_ORG}.visualstudio.com`,
      )
      .replace(
        new RegExp(`dev\\.azure\\.com/${reEscape(ORG)}\\b`, "gi"),
        `dev.azure.com/${FAKE_ORG}`,
      )
      // Any e-mail left (in rich text, history…) becomes a placeholder.
      .replace(
        /[A-Za-z0-9._%+-]+@(?!example\.test)[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
        "someone@example.test",
      )
      .replace(new RegExp(`\\b${reEscape(ORG)}\\b`, "gi"), FAKE_ORG);
    return out;
  };
}

main().catch((e) => {
  console.error(String(e?.message ?? e));
  process.exit(1);
});
