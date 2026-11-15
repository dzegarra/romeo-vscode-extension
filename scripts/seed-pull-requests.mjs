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
// Part 1 is 010 T033, part 2 is T035.

import { createHash } from "node:crypto";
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
   * One request. GETs (and read-only POSTs, `read: true`) always run; writes are only logged with
   * --dry-run and return undefined. Non-2xx throws an error naming the method, the short URL, the
   * status and Azure DevOps' error type (`typeKey`), never a header or a body.
   */
  async function call(
    method,
    path,
    {
      body,
      version = "7.1",
      allow404 = false,
      read = false,
      contentType = "application/json",
    } = {},
  ) {
    const url = new URL(path.startsWith("http") ? path : BASE + path);
    if (!url.searchParams.has("api-version")) url.searchParams.set("api-version", version);
    if (!url.href.startsWith(BASE + "/")) throw new Error(`Refusing ${method} ${shortUrl(url)}`);
    if (method !== "GET" && !read) {
      writes++;
      if (dryRun) {
        console.log(`    [dry-run] ${method} ${shortUrl(url)}`);
        return undefined;
      }
    }
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: auth,
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": contentType } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    if (allow404 && res.status === 404) return undefined;
    const text = await res.text();
    if (!res.ok) {
      let typeKey = "";
      try {
        typeKey = JSON.parse(text).typeKey ?? "";
      } catch {
        // not JSON
      }
      throw new Error(`${method} ${shortUrl(url)} → ${res.status}${typeKey ? ` ${typeKey}` : ""}`);
    }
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

// ---------------------------------------------------------------- part 1

const ZERO = "0".repeat(40);
const enc = encodeURIComponent;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b64 = (text) => Buffer.from(text, "utf8").toString("base64");

/** The pipeline of the seed: its one step passes, fails or sleeps, as `ci-mode.txt` says. */
export const PIPELINE_NAME = "sidebar-ci";
export const PIPELINE_PATH = "/.azuredevops/sidebar-ci.yml";
const SLOW =
  "or(contains(variables['System.PullRequest.SourceBranch'], '-ci-slow'), contains(variables['System.PullRequest.SourceBranch'], '-auto-complete'))";
export const PIPELINE_YAML = `# Seeded by scripts/seed-pull-requests.mjs (010 research R10). Run by the build validation
# policy of main. Branches named *-ci-slow or *-auto-complete wait 50 minutes in an agentless job
# (no hosted agent held: the organization has one); the others pass or fail as ci-mode.txt says.
trigger: none
pr: none
jobs:
  - job: wait
    displayName: Seeded wait (agentless)
    pool: server
    timeoutInMinutes: 60
    condition: ${SLOW}
    steps:
      - task: Delay@1
        inputs:
          delayForMinutes: "50"
  - job: check
    displayName: Seeded check
    condition: not(${SLOW})
    pool:
      vmImage: ubuntu-latest
    steps:
      - bash: |
          mode=$(cat ci-mode.txt 2>/dev/null || echo pass)
          echo "ci-mode: $mode"
          if [ "$mode" = "fail" ]; then echo "Seeded failure"; exit 1; fi
          echo "ok"
        displayName: Seeded check
`;

/** Policy type ids (Azure DevOps documentation; not verified in docs/azure-devops-api.md yet). */
const POLICY_BUILD = "0609b952-1397-4640-95ec-e00a01b2c241";
const POLICY_MIN_REVIEWERS = "fa4e907d-c16b-4a4c-9dfa-4906e5d171dd";

/** R1 of each project (docs/phase-one-validation.md); Custom's in-progress requirement is #51. */
const R1 = { basic: 2, agile: 12, scrum: 24, cmmi: 36, "agile-custom": 51 };
/** Agile only: the bug inside #12 (B2), for "a PR on a bug row counts for its card". */
const AGILE_BUG_IN_CARD = 21;

/** Read helpers bound to one client and project. */
function api(c, project) {
  const P = `/${enc(project)}`;
  return {
    P,
    get: (path, opts) => c.call("GET", P + path, opts),
    post: (path, body, opts) => c.call("POST", P + path, { body, ...opts }),
    patch: (path, body, opts) => c.call("PATCH", P + path, { body, ...opts }),
    put: (path, body, opts) => c.call("PUT", P + path, { body, ...opts }),
  };
}

async function repositoryOf(a, p) {
  const repos = (await a.get("/_apis/git/repositories")).value ?? [];
  const repo = repos.find((r) => r.name === (p.repository ?? p.name));
  if (!repo) throw new Error(`${p.name}: no repository ${p.repository ?? p.name}`);
  return repo;
}

/** The head of a branch, compared exactly (the filter matches by prefix, API-GIT-2). */
async function headOf(a, repoId, branch) {
  const refs =
    (await a.get(`/_apis/git/repositories/${repoId}/refs?filter=${enc(`heads/${branch}`)}`))
      .value ?? [];
  return refs.find((r) => r.name === `refs/heads/${branch}`)?.objectId;
}

/** Pushes one commit adding or editing files on a branch (API-GIT-3). Returns the new head. */
async function push(a, repoId, branch, oldObjectId, files, comment) {
  const changes = await Promise.all(
    Object.entries(files).map(async ([path, content]) => {
      const exists =
        oldObjectId !== ZERO &&
        (await a.get(
          `/_apis/git/repositories/${repoId}/items?path=${enc(path)}&versionDescriptor.version=${enc(branch)}&versionDescriptor.versionType=branch`,
          { allow404: true },
        )) !== undefined;
      return {
        changeType: exists ? "edit" : "add",
        item: { path },
        newContent: { content: b64(content), contentType: "base64encoded" },
      };
    }),
  );
  const answer = await a.post(`/_apis/git/repositories/${repoId}/pushes`, {
    refUpdates: [{ name: `refs/heads/${branch}`, oldObjectId }],
    commits: [{ comment, changes }],
  });
  return answer?.refUpdates?.[0]?.newObjectId;
}

/**
 * main exists, with the pipeline file and ci-mode.txt "pass". A protected main refuses pushes
 * (API-GIT-6): the files then go through a pull request of their own, approved and completed.
 */
async function ensureMain(a, repo, { protectedMain, me }) {
  const itemOnMain = (path) =>
    a.get(
      `/_apis/git/repositories/${repo.id}/items?path=${enc(path)}&versionDescriptor.version=main&versionDescriptor.versionType=branch`,
      { allow404: true },
    );
  const head = await headOf(a, repo.id, "main");
  const current = head
    ? await a.get(
        `/_apis/git/repositories/${repo.id}/items?path=${enc(PIPELINE_PATH)}&versionDescriptor.version=main&versionDescriptor.versionType=branch&includeContent=true`,
        { allow404: true },
      )
    : undefined;
  if (current?.content === PIPELINE_YAML) {
    console.log("  = main with the seed pipeline");
    return head;
  }
  const files = {
    [PIPELINE_PATH]: PIPELINE_YAML,
    ...(head && (await itemOnMain("/ci-mode.txt")) !== undefined
      ? {}
      : { "/ci-mode.txt": "pass\n" }),
    ...(head ? {} : { "/README.md": "# Seeded by scripts/seed-pull-requests.mjs\n" }),
  };
  if (!head || !protectedMain) {
    console.log(
      !head
        ? "  + main, first commit"
        : current
          ? "  ~ seed pipeline file updated on main"
          : "  + seed pipeline file on main",
    );
    return push(a, repo.id, "main", head ?? ZERO, files, "Seed: sidebar-ci pipeline (010)");
  }
  // One branch per version of the file, so a rerun after an update makes a new pull request.
  const version = createHash("sha1").update(PIPELINE_YAML).digest("hex").slice(0, 7);
  const branch = `sidebar/seed-pipeline-${version}`;
  console.log(`  + seed pipeline file through ${branch} (main is protected)`);
  if (!(await headOf(a, repo.id, branch))) {
    const changes = [];
    for (const [path, content] of Object.entries(files))
      changes.push({
        changeType: (await itemOnMain(path)) === undefined ? "add" : "edit",
        item: { path },
        newContent: { content: b64(content), contentType: "base64encoded" },
      });
    const answer = await a.post(`/_apis/git/repositories/${repo.id}/pushes`, {
      refUpdates: [{ name: `refs/heads/${branch}`, oldObjectId: ZERO }],
      commits: [{ parents: [head], comment: "Seed: sidebar-ci pipeline (010)", changes }],
    });
    if (!answer) return head; // dry run
  }
  const pr = await ensurePr(a, repo, branch, {
    title: "Seed: sidebar-ci pipeline",
    draft: false,
    workItems: [],
  });
  await completePr(a, repo, pr, me, { deleteSourceBranch: true });
  return headOf(a, repo.id, "main");
}

async function ensurePipeline(a, repo) {
  const all = (await a.get("/_apis/pipelines?$top=200")).value ?? [];
  const found = all.find((x) => x.name === PIPELINE_NAME);
  if (found) {
    console.log(`  = pipeline ${PIPELINE_NAME}`);
    return found.id;
  }
  console.log(`  + pipeline ${PIPELINE_NAME}`);
  const created = await a.post("/_apis/pipelines", {
    name: PIPELINE_NAME,
    configuration: {
      type: "yaml",
      path: PIPELINE_PATH,
      repository: { id: repo.id, type: "azureReposGit" },
    },
  });
  return created?.id;
}

const mainPolicy = (c, repoId) =>
  (c.settings?.scope ?? []).some(
    (s) => s.repositoryId === repoId && s.refName === "refs/heads/main",
  );

/** Build validation and one required reviewer on main (the creator's vote counts, part 1 alone). */
async function ensurePolicies(a, repo, pipelineId) {
  const configs = (await a.get("/_apis/policy/configurations")).value ?? [];
  const onMain = (c) => mainPolicy(c, repo.id);
  const scope = [{ repositoryId: repo.id, refName: "refs/heads/main", matchKind: "exact" }];
  const wanted = [
    {
      label: "build validation",
      typeId: POLICY_BUILD,
      settings: {
        buildDefinitionId: pipelineId,
        displayName: PIPELINE_NAME,
        manualQueueOnly: false,
        queueOnSourceUpdateOnly: true,
        validDuration: 0,
        scope,
      },
    },
    {
      label: "minimum reviewers (1, the creator's vote counts)",
      typeId: POLICY_MIN_REVIEWERS,
      settings: {
        minimumApproverCount: 1,
        creatorVoteCounts: true,
        allowDownvotes: false,
        resetOnSourcePush: false,
        scope,
      },
    },
  ];
  for (const w of wanted) {
    // Ours: the build policy of our pipeline; any minimum-reviewers policy on main will do.
    const ours = (c) =>
      w.typeId === POLICY_BUILD ? c.settings?.buildDefinitionId === pipelineId : true;
    if (configs.some((c) => c.type?.id === w.typeId && onMain(c) && ours(c))) {
      console.log(`  = policy: ${w.label}`);
      continue;
    }
    if (pipelineId === undefined && w.typeId === POLICY_BUILD) {
      console.log(`  + policy: ${w.label} (after the pipeline exists)`);
      continue;
    }
    console.log(`  + policy: ${w.label}`);
    await a.post("/_apis/policy/configurations", {
      isEnabled: true,
      isBlocking: true,
      type: { id: w.typeId },
      settings: w.settings,
    });
  }
}

/** A branch from main with its own file (so its PR has a change) and its ci-mode. */
async function ensureBranch(a, repo, mainHead, branch, mode) {
  const head = await headOf(a, repo.id, branch);
  if (head) {
    console.log(`  = branch ${branch}`);
    return head;
  }
  console.log(`  + branch ${branch} (ci-mode ${mode})`);
  if (!mainHead) return undefined;
  // A new branch is created by the push itself, from main's head.
  const answer = await a.post(`/_apis/git/repositories/${repo.id}/pushes`, {
    refUpdates: [{ name: `refs/heads/${branch}`, oldObjectId: ZERO }],
    commits: [
      {
        parents: [mainHead],
        comment: `Seed: ${branch}`,
        changes: [
          {
            changeType: "add",
            item: { path: `/seed/${branch.replaceAll("/", "-")}.txt` },
            newContent: { content: b64(`${branch}\n`), contentType: "base64encoded" },
          },
          {
            changeType: "edit",
            item: { path: "/ci-mode.txt" },
            newContent: { content: b64(`${mode}\n`), contentType: "base64encoded" },
          },
        ],
      },
    ],
  });
  return answer?.refUpdates?.[0]?.newObjectId;
}

/**
 * Queues the PR's build again when its last one was cancelled (the policy evaluation is
 * re-queued; not verified in docs/azure-devops-api.md yet).
 */
async function ensureBuild(a, projectId, pr) {
  if (!pr?.pullRequestId || pr.isDraft || pr.status !== "active") return;
  const builds =
    (
      await a.get(
        `/_apis/build/builds?branchName=${enc(`refs/pull/${pr.pullRequestId}/merge`)}&$top=1`,
      )
    ).value ?? [];
  if (builds[0]?.result !== "canceled") return;
  const evaluations =
    (
      await a.get(
        `/_apis/policy/evaluations?artifactId=${enc(`vstfs:///CodeReview/CodeReviewId/${projectId}/${pr.pullRequestId}`)}`,
        { version: "7.1-preview.1" },
      )
    ).value ?? [];
  const build = evaluations.find((e) => e.configuration?.type?.id === POLICY_BUILD);
  if (!build) return;
  console.log(`  ~ re-queue the cancelled build of !${pr.pullRequestId}`);
  await a.patch(`/_apis/policy/evaluations/${build.evaluationId}`, undefined, {
    version: "7.1-preview.1",
  });
}

async function prOf(a, repo, branch) {
  const list =
    (
      await a.get(
        `/_apis/git/repositories/${repo.id}/pullrequests?searchCriteria.sourceRefName=${enc(`refs/heads/${branch}`)}&searchCriteria.status=all`,
      )
    ).value ?? [];
  return list.find((p) => p.status !== "abandoned");
}

async function ensurePr(a, repo, branch, { title, draft, workItems, reviewers = [] }) {
  const found = await prOf(a, repo, branch);
  if (found) {
    console.log(`  = PR !${found.pullRequestId} ${title}`);
    return found;
  }
  console.log(
    `  + PR ${title}${draft ? " (draft)" : ""}${workItems.length ? ` → #${workItems.join(", #")}` : ""}`,
  );
  return a.post(`/_apis/git/repositories/${repo.id}/pullrequests`, {
    sourceRefName: `refs/heads/${branch}`,
    targetRefName: "refs/heads/main",
    title,
    description: "Seeded by scripts/seed-pull-requests.mjs (010 research R10).",
    isDraft: Boolean(draft),
    workItemRefs: workItems.map((id) => ({ id: String(id) })),
    reviewers,
  });
}

/**
 * Completes a PR: the owner approves (their vote counts), then auto-complete merges it once the
 * build passes (API-PR-6). Work items are NOT transitioned: the finish scenario needs the item
 * left in its state. Waits up to 15 minutes.
 */
async function completePr(a, repo, pr, me, { deleteSourceBranch }) {
  if (!pr?.pullRequestId) return;
  if (pr.status === "completed") {
    console.log(`  = PR !${pr.pullRequestId} completed`);
    return;
  }
  console.log(`  + complete PR !${pr.pullRequestId} (keep branch: ${!deleteSourceBranch})`);
  const base = `/_apis/git/repositories/${repo.id}/pullrequests/${pr.pullRequestId}`;
  await a.put(`${base}/reviewers/${me}`, { vote: 10 });
  await a.patch(base, {
    autoCompleteSetBy: { id: me },
    completionOptions: {
      mergeStrategy: "squash",
      deleteSourceBranch,
      transitionWorkItems: false,
      mergeCommitMessage: `Seed: ${pr.title}`,
    },
  });
  for (let i = 0; i < 90; i++) {
    const now = await a.get(base);
    if (!now || now.status === "completed") return;
    await sleep(10_000);
  }
  console.warn(
    `  ! PR !${pr.pullRequestId} not completed after 15 min (build queued?); run again later`,
  );
}

/** The process of a project: requirement and task types, and their states in process order. */
async function processOf(a, team) {
  const bc = await a.get(`/${enc(team)}/_apis/work/backlogconfiguration`);
  const requirement = bc.requirementBacklog.defaultWorkItemType.name;
  const task = bc.taskBacklog.defaultWorkItemType.name;
  const states = async (type) =>
    (await a.get(`/_apis/wit/workitemtypes/${enc(type)}/states`)).value ?? [];
  return {
    requirement,
    task,
    reqStates: await states(requirement),
    taskStates: await states(task),
  };
}

async function findByTitle(a, title) {
  const q = await a.post(
    "/_apis/wit/wiql",
    {
      query: `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.Title] = '${title.replaceAll("'", "''")}'`,
    },
    { read: true },
  );
  return q.workItems?.[0]?.id;
}

/**
 * Moves an item to a state. A process rule can require fields for that state (API-PROCX-8: the
 * Custom "Squad" for "In Review"): refused, it retries with the custom fields of `template`.
 */
async function setState(a, id, state, template) {
  const current = await a.get(`/_apis/wit/workitems/${id}`);
  if (!current || current.fields["System.State"] === state) return;
  console.log(`  ~ #${id} → ${state}`);
  const patch = (extra) =>
    a.patch(
      `/_apis/wit/workitems/${id}`,
      [
        { op: "add", path: "/fields/System.State", value: state },
        ...Object.entries(extra).map(([k, v]) => ({ op: "add", path: `/fields/${k}`, value: v })),
      ],
      { contentType: "application/json-patch+json" },
    );
  try {
    await patch({});
  } catch (e) {
    if (!/RuleValidationException/.test(String(e))) throw e;
    const custom = Object.fromEntries(
      Object.entries(template.fields).filter(([k]) => k.startsWith("Custom.")),
    );
    console.log(
      `    a rule refused it; again with ${Object.keys(custom).join(", ") || "no custom field"}`,
    );
    await patch(custom);
  }
}

/** Creates a work item in its first state (a new item starts there), then moves it. */
async function ensureItem(a, { title, type, fields, parent, state, template }) {
  const existing = await findByTitle(a, title);
  if (existing) {
    console.log(`  = #${existing} ${title}`);
    await setState(a, existing, state, template);
    return existing;
  }
  console.log(`  + ${type} "${title}" → ${state}`);
  const ops = [
    { op: "add", path: "/fields/System.Title", value: title },
    ...Object.entries(fields).map(([k, v]) => ({ op: "add", path: `/fields/${k}`, value: v })),
    ...(parent
      ? [
          {
            op: "add",
            path: "/relations/-",
            value: {
              rel: "System.LinkTypes.Hierarchy-Reverse",
              url: `${BASE}/_apis/wit/workItems/${parent}`,
            },
          },
        ]
      : []),
  ];
  const created = await a.post(`/_apis/wit/workitems/$${enc(type)}`, ops, {
    contentType: "application/json-patch+json",
  });
  if (!created?.id) return undefined;
  await setState(a, created.id, state, template);
  return created.id;
}

async function seedProject(c, p, me) {
  console.log(`\n${p.name}`);
  const a = api(c, p.name);
  const project = await c.call("GET", `/_apis/projects/${enc(p.name)}`);
  const team = project.defaultTeam.name;
  const repo = await repositoryOf(a, p);
  const r1 = R1[p.slug];

  const existing = (await a.get("/_apis/policy/configurations")).value ?? [];
  const protectedMain = existing.some((c) => c.isEnabled && mainPolicy(c, repo.id));
  if (protectedMain)
    console.log("  ! main already has policies: the seed adds its own beside them");
  const mainHead = await ensureMain(a, repo, { protectedMain, me });
  const pipelineId = await ensurePipeline(a, repo);
  // Policies only block pushes to main (API-GIT-6): they come right after main is set.
  await ensurePolicies(a, repo, pipelineId);

  const r1Item = await a.get(`/_apis/wit/workitems/${r1}?$expand=relations`);
  const assignedTo = r1Item.fields["System.AssignedTo"]?.uniqueName;
  const iteration = r1Item.fields["System.IterationPath"];
  const area = r1Item.fields["System.AreaPath"];
  const children = (r1Item.relations ?? [])
    .filter((r) => r.rel === "System.LinkTypes.Hierarchy-Forward")
    .map((r) => Number(r.url.split("/").pop()));

  // 1. Draft, CI failed / running / passed, and a completed PR whose branch stays (2.4 clean).
  const scenarios = [
    { branch: `sidebar/${r1}-draft`, mode: "pass", title: "Seed: draft", draft: true, items: [r1] },
    {
      branch: `sidebar/${r1}-ci-fail`,
      mode: "fail",
      title: "Seed: CI fails",
      items: [children[0] ?? r1],
    },
    {
      branch: `sidebar/${r1}-ci-slow`,
      mode: "slow",
      title: "Seed: CI running",
      items: [children[1] ?? r1],
    },
    { branch: `sidebar/${r1}-ci-pass`, mode: "pass", title: "Seed: CI passes", items: [r1] },
    {
      branch: `sidebar/${r1}-merged-kept`,
      mode: "pass",
      title: "Seed: merged, branch kept",
      items: [r1],
      complete: { deleteSourceBranch: false },
    },
  ];
  if (p.slug === "agile")
    scenarios.push({
      branch: `sidebar/${AGILE_BUG_IN_CARD}-bug-in-card`,
      mode: "pass",
      title: "Seed: PR on a bug inside a card",
      items: [AGILE_BUG_IN_CARD],
    });

  // 2. Finish (2.3, 6.2–6.5): an item whose task is closed, its PR completed, the item left in its
  //    first InProgress state; and a copy in a later InProgress state where the type has one.
  const proc = await processOf(a, team);
  const firstIn = proc.reqStates.find((s) => s.category === "InProgress")?.name;
  const laterIn = proc.reqStates.filter((s) => s.category === "InProgress")[1]?.name;
  const taskDone = proc.taskStates.find((s) => s.category === "Completed")?.name;
  const common = {
    "System.AssignedTo": assignedTo,
    "System.IterationPath": iteration,
    "System.AreaPath": area,
  };
  const finishItems = [];
  for (const [suffix, state] of [
    ["first", firstIn],
    ["later", laterIn],
  ]) {
    if (!state) {
      console.log(
        `  - no later InProgress state on ${proc.requirement}: no "${suffix}" finish item`,
      );
      continue;
    }
    const title = `[seed] Finish me (${suffix} in-progress state)`;
    const id = await ensureItem(a, {
      title,
      type: proc.requirement,
      fields: common,
      state,
      template: r1Item,
    });
    if (id)
      await ensureItem(a, {
        title: `[seed] Task of #${id}, closed`,
        type: proc.task,
        fields: common,
        parent: id,
        state: taskDone,
        template: r1Item,
      });
    finishItems.push({ suffix, id });
  }
  for (const f of finishItems)
    scenarios.push({
      branch: `sidebar/finish-${f.suffix}`,
      mode: "pass",
      title: `Seed: finish (${f.suffix})`,
      items: f.id ? [f.id] : [],
      complete: { deleteSourceBranch: true },
    });

  for (const s of scenarios) {
    // A completed PR may have deleted its branch: the PR is the key then, not the branch.
    if (!(await prOf(a, repo, s.branch))) await ensureBranch(a, repo, mainHead, s.branch, s.mode);
    const pr = s.items.length
      ? await ensurePr(a, repo, s.branch, { title: s.title, draft: s.draft, workItems: s.items })
      : undefined;
    await ensureBuild(a, project.id, pr);
    if (s.complete) await completePr(a, repo, pr, me, s.complete);
  }
}

async function part1(owner, ctx) {
  const me = (await owner.call("GET", "/_apis/connectionData", { version: "7.1-preview" }))
    .authenticatedUser.id;
  for (const p of ctx.projects) await seedProject(owner, p, me);
  console.log(
    `\n${owner.writes()} write${owner.writes() === 1 ? "" : "s"}${ctx.dryRun ? " would be sent" : " sent"}.`,
  );
}

// ---------------------------------------------------------------- part 2

/** Sets a reviewer's vote once (the reviewer's own client: a vote is the voter's write). */
async function ensureVote(a, repo, pr, voterId, vote) {
  if (!pr?.pullRequestId) return;
  const base = `/_apis/git/repositories/${repo.id}/pullrequests/${pr.pullRequestId}`;
  const current = (await a.get(`${base}/reviewers`)).value?.find((r) => r.id === voterId);
  if (current?.vote === vote) {
    console.log(`  = vote ${vote} on !${pr.pullRequestId}`);
    return;
  }
  console.log(`  + vote ${vote} on !${pr.pullRequestId}`);
  await a.put(`${base}/reviewers/${voterId}`, { vote });
}

/** Sets auto-complete on a PR, without transitioning its work items (API-PR-6). */
async function ensureAutoComplete(a, repo, pr, setById) {
  if (!pr?.pullRequestId) return;
  if (pr.autoCompleteSetBy) {
    console.log(`  = auto-complete on !${pr.pullRequestId}`);
    return;
  }
  console.log(`  + auto-complete on !${pr.pullRequestId}`);
  await a.patch(`/_apis/git/repositories/${repo.id}/pullrequests/${pr.pullRequestId}`, {
    autoCompleteSetBy: { id: setById },
    completionOptions: {
      mergeStrategy: "squash",
      deleteSourceBranch: false,
      transitionWorkItems: false,
    },
  });
}

async function seedReviews(owner, reviewer, p, ids) {
  console.log(`\n${p.name}`);
  const a = api(owner, p.name);
  const b = api(reviewer, p.name);
  const repo = await repositoryOf(a, p);
  const mainHead = await headOf(a, repo.id, "main");
  if (!mainHead) {
    console.log("  ! no main yet: run part 1 first");
    return;
  }
  const r1 = R1[p.slug];

  // Waiting for the owner's review: authored by the second identity (branch pushed by them too).
  for (const [kind, isRequired] of [
    ["required", true],
    ["optional", false],
  ]) {
    const branch = `sidebar/${r1}-review-${kind}`;
    await ensureBranch(b, repo, mainHead, branch, "pass");
    await ensurePr(b, repo, branch, {
      title: `Seed: review (${kind})`,
      workItems: [r1],
      reviewers: [{ id: ids.owner, isRequired }],
    });
  }

  // The owner's PRs that the second identity votes on.
  const waiting = `sidebar/${r1}-waiting-author`;
  await ensureBranch(a, repo, mainHead, waiting, "pass");
  const waitingPr = await ensurePr(a, repo, waiting, {
    title: "Seed: changes requested",
    workItems: [r1],
  });
  await ensureVote(b, repo, waitingPr, ids.reviewer, -5);

  const ship = `sidebar/${r1}-ship`;
  await ensureBranch(a, repo, mainHead, ship, "pass");
  const shipPr = await ensurePr(a, repo, ship, { title: "Seed: ready to ship", workItems: [r1] });
  await ensureVote(b, repo, shipPr, ids.reviewer, 10);

  // Auto-complete set, held back by its slow build so that it stays in flight (API-PR-6).
  const auto = `sidebar/${r1}-auto-complete`;
  await ensureBranch(a, repo, mainHead, auto, "slow");
  const autoPr = await ensurePr(a, repo, auto, {
    title: "Seed: auto-complete set",
    workItems: [r1],
  });
  await ensureVote(b, repo, autoPr, ids.reviewer, 10);
  await ensureAutoComplete(a, repo, autoPr, ids.owner);
}

async function part2(owner, reviewer, ctx) {
  const idOf = async (c) =>
    (await c.call("GET", "/_apis/connectionData", { version: "7.1-preview" })).authenticatedUser.id;
  const ids = { owner: await idOf(owner), reviewer: await idOf(reviewer) };
  if (ids.owner === ids.reviewer)
    throw new Error(
      "AZURE_DEVOPS_EXT_PAT_2 belongs to the same identity: part 2 needs another one.",
    );
  for (const p of ctx.projects) await seedReviews(owner, reviewer, p, ids);
  const n = owner.writes() + reviewer.writes();
  console.log(`\n${n} write${n === 1 ? "" : "s"}${ctx.dryRun ? " would be sent" : " sent"}.`);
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
