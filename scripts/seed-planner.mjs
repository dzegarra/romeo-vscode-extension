#!/usr/bin/env node
// Seeds "My Scrum project" on the test organization for the release planner (032): Team A, B, C,
// three releases on two cadences, and a backlog of Epics → Features → PBIs/Bugs → Tasks whose
// sprints, states and load follow today's date.
//
//   npm run seed:planner [-- --dry-run] [-- --reset]
//
// Uses AZURE_DEVOPS_EXT_PAT from .env, read into this process only.
//
// Rules (constitution VII):
// - Only https://dzegarra.visualstudio.com (dev.azure.com/dzegarra) is accepted.
// - A token is never printed: errors show the method, a shortened URL and the status only.
// - Teams, areas and sprints are idempotent. Work items carry the tag `planner-seed`: when some
//   exist, the run stops before creating items unless --reset, which deletes them first (recycle bin).
// - The data comes from a seeded PRNG: every run plans the same backlog.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ALLOWED_ORG = "https://dzegarra.visualstudio.com";
const BASE = "https://dev.azure.com/dzegarra";
const PROJECT = "My Scrum project";
const TAG = "planner-seed";
const TODAY = new Date(Date.UTC(2026, 11, 5));
const DAY = 86_400_000;
const enc = encodeURIComponent;

// ---------------------------------------------------------------- environment and client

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
  const args = { dryRun: false, reset: false };
  for (const a of argv) {
    if (a === "--dry-run") args.dryRun = true;
    else if (a === "--reset") args.reset = true;
    else throw new Error(`Unknown argument: ${a}`);
  }
  return args;
}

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

const shortUrl = (url) =>
  url.origin +
  url.pathname
    .split("/")
    .map((p) => (p.length > 24 ? p.slice(0, 8) + "…" : p))
    .join("/");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function client({ auth, dryRun }) {
  let writes = 0;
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
      if (dryRun) return undefined;
    }
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, {
        method,
        headers: {
          Authorization: auth,
          Accept: "application/json",
          ...(body !== undefined ? { "Content-Type": contentType } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      if ((res.status === 429 || res.status === 503) && attempt < 5) {
        await sleep(Number(res.headers.get("retry-after") ?? 5) * 1000);
        continue;
      }
      if (allow404 && res.status === 404) return undefined;
      const text = await res.text();
      if (!res.ok) {
        let detail = "";
        try {
          const j = JSON.parse(text);
          detail = [j.typeKey, j.message].filter(Boolean).join(": ").slice(0, 200);
        } catch {
          // not JSON
        }
        throw new Error(`${method} ${shortUrl(url)} → ${res.status}${detail ? ` ${detail}` : ""}`);
      }
      return text ? JSON.parse(text) : undefined;
    }
  }
  return { call, writes: () => writes };
}

// ---------------------------------------------------------------- PRNG and helpers

function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(32);
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
const chance = (p) => rnd() < p;
function shuffle(xs) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const iso = (d) => d.toISOString().slice(0, 10) + "T00:00:00Z";
const addDays = (d, n) => new Date(d.getTime() + n * DAY);

// ---------------------------------------------------------------- shape of the data

/** Sprints run Monday to Friday of their last week. */
const RELEASES = [
  { name: "Release 1", start: new Date(Date.UTC(2026, 9, 5)), count: 20, weeks: 2 },
  { name: "Release 2", start: new Date(Date.UTC(2026, 9, 5)), count: 14, weeks: 2 },
  { name: "Release 3", start: new Date(Date.UTC(2026, 9, 12)), count: 8, weeks: 3 },
].map((r) => ({
  ...r,
  sprints: Array.from({ length: r.count }, (_, i) => {
    const start = addDays(r.start, i * r.weeks * 7);
    return { name: `Sprint ${i + 1}`, index: i, start, finish: addDays(start, r.weeks * 7 - 3) };
  }),
}));
const releaseOf = (name) => RELEASES.find((r) => r.name === name);

const TEAMS = [
  { name: "Team A", releases: ["Release 1", "Release 2"], velocity: 26 },
  { name: "Team B", releases: ["Release 1", "Release 2"], velocity: 22 },
  { name: "Team C", releases: ["Release 3"], velocity: 34 },
];
const teamOf = (name) => TEAMS.find((t) => t.name === name);
const areaOf = (team) => `${PROJECT}\\${team}`;
const iterationOf = (release, sprint) =>
  `${PROJECT}\\${release}${sprint ? `\\${sprint.name}` : ""}`;

/** One fictional online store: Epics are product areas, each with its Features and their object. */
const EPICS = [
  {
    title: "Checkout revamp",
    team: "Team A",
    release: "Release 1",
    features: [
      ["One-page checkout", "the checkout form"],
      ["Saved carts", "saved carts"],
      ["Guest checkout", "guest orders"],
      ["Order summary", "the order summary"],
      ["Delivery slots", "delivery slots"],
      ["Gift options", "gift wrapping and notes"],
    ],
  },
  {
    title: "Product search",
    team: "Team B",
    release: "Release 1",
    features: [
      ["Search suggestions", "search suggestions"],
      ["Faceted filters", "search filters"],
      ["Typo tolerance", "misspelled searches"],
      ["Search analytics", "search reports"],
      ["Synonyms", "search synonyms"],
    ],
  },
  {
    title: "Mobile app",
    team: "Team C",
    release: "Release 3",
    features: [
      ["App onboarding", "the welcome screens"],
      ["Push notifications", "push notifications"],
      ["Offline wishlist", "the offline wishlist"],
      ["Barcode scanner", "the barcode scanner"],
    ],
  },
  {
    title: "Payments",
    team: "Team A",
    release: "Release 2",
    features: [
      ["Card wallet", "stored cards"],
      ["Buy now, pay later", "instalment plans"],
      ["Refunds", "refunds"],
      ["3-D Secure 2", "payment challenges"],
      ["Payment retries", "failed payments"],
      ["Invoices", "invoices"],
      ["Multi-currency", "prices in other currencies"],
    ],
  },
  {
    title: "Loyalty programme",
    team: "Team B",
    release: "Release 2",
    features: [
      ["Points balance", "loyalty points"],
      ["Rewards catalogue", "rewards"],
      ["Member tiers", "member tiers"],
      ["Referral codes", "referral codes"],
    ],
  },
  { title: "Customer onboarding", team: "Team C", release: "Release 3", features: [] },
  {
    title: "Order tracking",
    team: "Team A",
    release: "Release 1",
    features: [
      ["Tracking page", "the tracking page"],
      ["Carrier updates", "carrier events"],
      ["Delivery notifications", "delivery e-mails"],
      ["Returns portal", "returns"],
      ["Order history", "past orders"],
    ],
  },
  {
    title: "Catalogue management",
    team: "Team B",
    release: "Release 2",
    features: [
      ["Bulk product import", "product imports"],
      ["Product variants", "product variants"],
      ["Image gallery", "product images"],
      ["Price rules", "price rules"],
      ["Stock alerts", "stock alerts"],
      ["Category tree", "categories"],
    ],
  },
  {
    title: "Reviews and ratings",
    team: "Team C",
    release: "Release 3",
    features: [
      ["Write a review", "reviews"],
      ["Review moderation", "flagged reviews"],
      ["Photo reviews", "review photos"],
    ],
  },
  {
    title: "Accessibility",
    team: "Team A",
    release: "Release 2",
    features: [
      ["Keyboard navigation", "keyboard focus"],
      ["Screen reader labels", "screen reader labels"],
      ["Colour contrast", "colour contrast"],
      ["Zoom layouts", "zoomed layouts"],
      ["Video captions", "video captions"],
    ],
  },
  { title: "Data platform migration", team: "Team B", release: "Release 2", features: [] },
  {
    title: "Personalisation",
    team: "Team C",
    release: "Release 3",
    features: [
      ["Recommended for you", "recommendations"],
      ["Recently viewed", "recently viewed products"],
      ["Personal offers", "personal offers"],
    ],
  },
];

const PERSONAS = ["shopper", "returning customer", "store manager", "support agent", "guest"];
const STORIES = [
  (o) => `see ${o} at a glance`,
  (o) => `edit ${o}`,
  (o) => `filter ${o}`,
  (o) => `get notified about changes to ${o}`,
  (o) => `share ${o}`,
  (o) => `undo a change to ${o}`,
  (o) => `see the history of ${o}`,
  (o) => `export ${o}`,
  (o) => `use ${o} on mobile`,
  (o) => `sort ${o}`,
];
const TECH = [
  (o) => `API: endpoints for ${o}`,
  (o) => `Telemetry for ${o}`,
  (o) => `Accessibility pass on ${o}`,
  (o) => `Performance: cache ${o}`,
  (o) => `Feature flag for ${o}`,
];
const BUGS = [
  (o) => `Error 500 when saving ${o}`,
  (o) => `${cap(o)} shows stale data after refresh`,
  (o) => `Layout breaks on ${o} at small widths`,
  (o) => `Wrong totals in ${o}`,
  (o) => `Slow load of ${o} on 3G`,
];
const TASKS = [
  ["Design", "Design"],
  ["API", "Development"],
  ["UI", "Development"],
  ["Tests", "Testing"],
  ["Review", "Development"],
];
const TAGS = ["frontend", "api", "tech-debt", "ux", "backend"];
const EFFORTS = [1, 2, 3, 3, 5, 5, 5, 8, 8, 13];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// ---------------------------------------------------------------- the plan of the backlog

/** Sprint load per team and release: capacity thins out after the next few sprints. */
function capacity(team, release, sprint) {
  const cur = currentIndex(release);
  const base = team.velocity;
  if (sprint.index <= cur + 2) return base;
  return Math.round(base * Math.max(0.25, 1 - (sprint.index - cur - 2) * 0.09));
}
function currentIndex(release) {
  const i = release.sprints.findIndex((s) => s.start <= TODAY && TODAY <= addDays(s.finish, 2));
  return i >= 0 ? i : release.sprints.findIndex((s) => s.start > TODAY);
}
function phase(release, sprint) {
  if (!sprint) return "none";
  const cur = currentIndex(release);
  return sprint.index < cur ? "past" : sprint.index === cur ? "current" : "future";
}

function planBacklog() {
  const load = new Map(); // `${team}|${release}` → Effort per sprint
  const loadOf = (team, release) => {
    const k = `${team}|${release}`;
    if (!load.has(k))
      load.set(
        k,
        Array.from({ length: releaseOf(release).count }, () => 0),
      );
    return load.get(k);
  };
  /** Earliest sprint from `from` (within `span`) with room for `effort`; undefined: no sprint. */
  function place(teamName, releaseName, from, span, effort) {
    const release = releaseOf(releaseName);
    const team = teamOf(teamName);
    const l = loadOf(teamName, releaseName);
    // A Feature starts where its team still has room: Features follow one another.
    const cap = (i) => capacity(team, release, release.sprints[i]);
    let start = from;
    while (start < release.count && l[start] >= cap(start) - 1) start++;
    for (let i = start; i < Math.min(release.count, start + span); i++) {
      if (l[i] + effort <= capacity(team, release, release.sprints[i])) {
        l[i] += effort;
        return release.sprints[i];
      }
    }
    return undefined;
  }

  const epics = [];
  let order = 1000;
  for (const e of EPICS) {
    const epic = { ...e, type: "Epic", features: [] };
    epics.push(epic);
    for (const [title, object] of e.features) {
      // A/B features may go to the other 2-week team; Team C's stay on Release 3.
      const team =
        e.team !== "Team C" && chance(0.2) ? (e.team === "Team A" ? "Team B" : "Team A") : e.team;
      const release = e.release;
      const feature = { title, object, team, release, type: "Feature", children: [] };
      epic.features.push(feature);
      const n = chance(0.08) ? 0 : int(2, 12);
      const span = int(2, 4);
      const stories = shuffle(STORIES);
      const tech = shuffle(TECH);
      for (let k = 0; k < n; k++) {
        const isTech = k > 0 && chance(0.25) && tech.length;
        const story = isTech
          ? tech.pop()(object)
          : `As a ${pick(PERSONAS)}, I can ${(stories.pop() ?? STORIES[0])(object)}`;
        const crossTeam =
          team !== "Team C" && chance(0.1) ? (team === "Team A" ? "Team B" : "Team A") : team;
        const effort = chance(0.06) ? undefined : pick(EFFORTS);
        // Later stories of a Feature are more often left unplanned.
        const sprint =
          k >= n - 2 && chance(0.25) ? undefined : place(crossTeam, release, 0, span, effort ?? 2);
        feature.children.push({
          type: "Product Backlog Item",
          title: story,
          team: crossTeam,
          release,
          sprint,
          effort,
          order: order++,
          tag: chance(0.3) ? pick(TAGS) : undefined,
          businessValue: int(1, 10) * 10,
          valueArea: isTech ? "Architectural" : "Business",
        });
      }
      if (team !== "Team C" && n > 0) {
        for (let k = int(0, 2); k > 0; k--) {
          const effort = pick([1, 2, 3]);
          feature.children.push({
            type: "Bug",
            title: pick(BUGS)(object),
            team,
            release,
            sprint: place(team, release, 0, span + 1, effort),
            effort,
            order: order++,
            priority: int(1, 3),
            severity: pick(["2 - High", "3 - Medium", "3 - Medium", "4 - Low"]),
          });
        }
      }
    }
  }
  assignStates(epics);
  return epics;
}

function assignStates(epics) {
  const reqs = epics.flatMap((e) => e.features.flatMap((f) => f.children));
  for (const r of reqs) {
    const rel = releaseOf(r.release);
    const p = phase(rel, r.sprint);
    const offset = r.sprint ? r.sprint.index - currentIndex(rel) : 0;
    r.state =
      p === "past"
        ? "Done"
        : p === "current"
          ? pick(["Done", "Done", "Committed", "Committed", "Committed", "Approved"])
          : p === "future"
            ? offset === 1
              ? chance(0.7)
                ? "Approved"
                : "New"
              : chance(0.35)
                ? "Approved"
                : "New"
            : "New";
  }
  // Carry-over: 1–2 unfinished PBIs per team in its last past sprint.
  for (const team of TEAMS) {
    for (const rn of team.releases) {
      const rel = releaseOf(rn);
      const last = currentIndex(rel) - 1;
      const candidates = reqs.filter(
        (r) => r.team === team.name && r.release === rn && r.sprint?.index === last,
      );
      for (const r of shuffle(candidates).slice(0, int(1, 2))) r.state = "Committed";
    }
  }
  for (const r of reqs) {
    r.assignee = r.state === "New" && chance(0.7) ? undefined : pick([0, 1]);
    const n = r.type === "Bug" ? int(0, 2) : int(0, 5);
    r.tasks = shuffle(TASKS)
      .slice(0, n)
      .map(([name, activity]) => {
        const state =
          r.state === "Done"
            ? "Done"
            : r.state === "Committed"
              ? pick(["To Do", "In Progress", "Done"])
              : "To Do";
        return {
          type: "Task",
          title: `${name}: ${r.title.replace(/^As an? [^,]+, I can /, "")}`,
          activity,
          state,
          remaining: state === "Done" ? 0 : int(1, 8),
          assignee: state === "To Do" ? undefined : r.assignee,
        };
      });
  }
  const roll = (items) =>
    items.length === 0
      ? "New"
      : items.every((i) => i.state === "Done")
        ? "Done"
        : items.some(
              (i) => i.state === "Done" || i.state === "Committed" || i.state === "In Progress",
            )
          ? "In Progress"
          : "New";
  for (const e of epics) {
    for (const f of e.features) {
      f.state = roll(f.children);
      const sprints = f.children.map((c) => c.sprint).filter(Boolean);
      if (sprints.length) {
        f.startDate = new Date(Math.min(...sprints.map((s) => s.start)));
        f.targetDate = new Date(Math.max(...sprints.map((s) => s.finish)));
      }
    }
    e.state = roll(e.features);
    const fs = e.features.filter((f) => f.startDate);
    if (fs.length) {
      e.startDate = new Date(Math.min(...fs.map((f) => f.startDate)));
      e.targetDate = new Date(Math.max(...fs.map((f) => f.targetDate)));
    }
  }
}

/** About 15 dependencies: forward ones, several across cadences, and three late on purpose. */
function planLinks(epics) {
  const reqs = epics
    .flatMap((e) => e.features.flatMap((f) => f.children))
    .filter((r) => r.type === "Product Backlog Item" && r.sprint);
  const links = [];
  const seen = new Set();
  const add = (pred, succ, kind) => {
    const k = `${pred.title}|${succ.title}`;
    if (pred === succ || seen.has(k)) return false;
    seen.add(k);
    links.push({ pred, succ, kind });
    return true;
  };
  const forward = (a, b) => a.sprint.finish < b.sprint.start;
  const late = (a, b) => b.sprint.start < a.sprint.finish && a.sprint.start < b.sprint.start;
  const tries = (n, filter, test, kind) => {
    for (let i = 0, made = 0; i < 2000 && made < n; i++) {
      const a = pick(reqs);
      const b = pick(reqs);
      if (filter(a, b) && test(a, b) && add(a, b, kind)) made++;
    }
  };
  const c = (r) => r.team === "Team C";
  tries(6, (a, b) => a.team === b.team, forward, "forward");
  tries(3, (a, b) => !c(a) && !c(b) && a.team !== b.team, forward, "cross-team");
  tries(3, (a, b) => c(a) !== c(b), forward, "cross-cadence");
  tries(
    3,
    (a, b) => a.team !== b.team && phase(releaseOf(b.release), b.sprint) !== "past",
    late,
    "late",
  );
  return links;
}

// ---------------------------------------------------------------- infrastructure

function api(c) {
  const P = `/${enc(PROJECT)}`;
  return {
    P,
    get: (path, opts) => c.call("GET", P + path, opts),
    post: (path, body, opts) => c.call("POST", P + path, { body, ...opts }),
    patch: (path, body, opts) => c.call("PATCH", P + path, { body, ...opts }),
    del: (path, opts) => c.call("DELETE", P + path, opts),
  };
}

const nodePath = (...parts) => parts.map(enc).join("/");

async function ensureTeamsAndAreas(c, a) {
  const teams = (await c.call("GET", `/_apis/projects/${enc(PROJECT)}/teams`)).value ?? [];
  for (const t of TEAMS) {
    if (teams.some((x) => x.name === t.name)) console.log(`= team ${t.name}`);
    else {
      console.log(`+ team ${t.name}`);
      await c.call("POST", `/_apis/projects/${enc(PROJECT)}/teams`, {
        body: { name: t.name, description: "Seeded for the release planner (032)." },
      });
    }
    const area = await a.get(`/_apis/wit/classificationnodes/Areas/${nodePath(t.name)}`, {
      allow404: true,
    });
    if (area) console.log(`= area ${t.name}`);
    else {
      console.log(`+ area ${t.name}`);
      await a.post(`/_apis/wit/classificationnodes/Areas`, { name: t.name });
    }
    const tfv = await a
      .get(`/${enc(t.name)}/_apis/work/teamsettings/teamfieldvalues`, { allow404: true })
      .catch(() => undefined);
    if (tfv?.defaultValue === areaOf(t.name)) console.log(`= ${t.name} owns its area`);
    else {
      console.log(`~ ${t.name} owns ${areaOf(t.name)}`);
      await a.patch(`/${enc(t.name)}/_apis/work/teamsettings/teamfieldvalues`, {
        defaultValue: areaOf(t.name),
        values: [{ value: areaOf(t.name), includeChildren: true }],
      });
    }
  }
}

async function ensureIterations(c, a, dryRun) {
  const root = await a.get(`/_apis/wit/classificationnodes/Iterations?$depth=3`);
  const subscribed = new Map();
  for (const t of TEAMS) {
    const list = await a
      .get(`/${enc(t.name)}/_apis/work/teamsettings/iterations`, { allow404: true })
      .catch(() => undefined);
    subscribed.set(t.name, list?.value ?? []);
  }
  for (const r of RELEASES) {
    const span = {
      startDate: iso(r.sprints[0].start),
      finishDate: iso(r.sprints.at(-1).finish),
    };
    let node = root.children?.find((n) => n.name === r.name);
    if (!node) {
      console.log(`+ ${r.name}`);
      node = await a.post(`/_apis/wit/classificationnodes/Iterations`, {
        name: r.name,
        attributes: span,
      });
    } else {
      console.log(`~ ${r.name} dates`);
      await a.patch(`/_apis/wit/classificationnodes/Iterations/${nodePath(r.name)}`, {
        attributes: span,
      });
    }
    // Old children that are not this release's sprints: unsubscribe, then delete into the release.
    for (const old of (node?.children ?? []).filter(
      (n) => !r.sprints.some((s) => s.name === n.name),
    )) {
      for (const [team, list] of subscribed) {
        if (list.some((i) => i.id === old.identifier)) {
          console.log(`- ${team} leaves ${r.name}\\${old.name}`);
          await a.del(`/${enc(team)}/_apis/work/teamsettings/iterations/${old.identifier}`);
        }
      }
      console.log(`- ${r.name}\\${old.name} (items moved to ${r.name})`);
      await a.del(
        `/_apis/wit/classificationnodes/Iterations/${nodePath(r.name, old.name)}?$reclassifyId=${node.id}`,
      );
    }
    for (const s of r.sprints) {
      const attributes = { startDate: iso(s.start), finishDate: iso(s.finish) };
      let sn = node?.children?.find((n) => n.name === s.name);
      if (!sn) {
        console.log(`+ ${r.name}\\${s.name} ${attributes.startDate.slice(0, 10)}`);
        sn = await a.post(`/_apis/wit/classificationnodes/Iterations/${nodePath(r.name)}`, {
          name: s.name,
          attributes,
        });
      } else if (
        sn.attributes?.startDate?.slice(0, 10) !== attributes.startDate.slice(0, 10) ||
        sn.attributes?.finishDate?.slice(0, 10) !== attributes.finishDate.slice(0, 10)
      ) {
        console.log(`~ ${r.name}\\${s.name} dates`);
        await a.patch(`/_apis/wit/classificationnodes/Iterations/${nodePath(r.name, s.name)}`, {
          attributes,
        });
      }
      s.identifier = sn?.identifier;
    }
  }
  if (dryRun) return;
  for (const t of TEAMS) {
    // A team made by the REST API has no valid backlog iteration: the project root.
    const settings = await a.get(`/${enc(t.name)}/_apis/work/teamsettings`);
    if (settings?.backlogIteration?.id !== root.identifier) {
      console.log(`~ ${t.name} backlog iteration: ${PROJECT}`);
      await a.patch(`/${enc(t.name)}/_apis/work/teamsettings`, {
        backlogIteration: root.identifier,
        defaultIterationMacro: "@currentIteration",
        bugsBehavior: "asRequirements",
      });
    }
    const list = subscribed.get(t.name);
    // A team takes part only in its releases: drop root sprints (e.g. Team B's old Sprint 3).
    for (const i of list) {
      const inRelease = t.releases.some((rn) => i.path?.startsWith(`${PROJECT}\\${rn}\\`));
      if (!inRelease) {
        console.log(`- ${t.name} leaves ${i.path}`);
        await a.del(`/${enc(t.name)}/_apis/work/teamsettings/iterations/${i.id}`);
      }
    }
    let added = 0;
    for (const rn of t.releases)
      for (const s of releaseOf(rn).sprints)
        if (!list.some((i) => i.id === s.identifier)) {
          await a.post(`/${enc(t.name)}/_apis/work/teamsettings/iterations`, { id: s.identifier });
          added++;
        }
    console.log(`${added ? "+" : "="} ${t.name} sprints (${added} added)`);
  }
}

// ---------------------------------------------------------------- capacity (035 People and capacity)

/** Capacity pages (6 h/day) and days off for a team's current and future sprints. Idempotent (PATCH). */
async function seedCapacity(c, project, teams, activities, dryRun) {
  const members = await c.call(
    "GET",
    `/_apis/projects/${enc(PROJECT)}/teams/${enc(`${PROJECT} Team`)}/members`,
  );
  const people = (members.value ?? []).map((m) => m.identity.id);
  if (!people.length) return;
  const today = TODAY.toISOString().slice(0, 10);
  const day = (iso) => `${iso}T00:00:00Z`;
  const P = `/${enc(project)}`;
  for (const team of teams) {
    const list = await c.call("GET", `${P}/${enc(team)}/_apis/work/teamsettings/iterations`);
    const sprints = (list.value ?? []).filter(
      (i) => !i.attributes?.finishDate || i.attributes.finishDate.slice(0, 10) >= today,
    );
    for (const [k, sprint] of sprints.entries()) {
      if (dryRun) continue;
      const base = `${P}/${enc(team)}/_apis/work/teamsettings/iterations/${sprint.id}`;
      // A sprint without dates (API-TEAM-21) takes capacity but no day off.
      const from = sprint.attributes?.startDate?.slice(0, 10);
      const at = (i) =>
        addDays(new Date(from + "T00:00:00Z"), i)
          .toISOString()
          .slice(0, 10);
      // A team day off on the second day of every third sprint; own days off alternate by person.
      if (from)
        await c.call("PATCH", `${base}/teamdaysoff`, {
          body: { daysOff: k % 3 === 0 ? [{ start: day(at(1)), end: day(at(1)) }] : [] },
        });
      for (const [j, id] of people.entries()) {
        await c.call("PATCH", `${base}/capacities/${id}`, {
          body: {
            activities: activities.map((name) => ({ capacityPerDay: 6, name })),
            daysOff: from && (k + j) % 2 === 0 ? [{ start: day(at(3)), end: day(at(4)) }] : [],
          },
        });
      }
    }
    console.log(`~ ${project} / ${team}: capacity and days off over ${sprints.length} sprints`);
  }
}

// ---------------------------------------------------------------- work items

async function seededIds(a) {
  const q = await a.post(
    "/_apis/wit/wiql",
    {
      query: `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.Tags] CONTAINS '${TAG}'`,
    },
    { read: true },
  );
  return (q.workItems ?? []).map((w) => w.id);
}

async function deleteSeeded(c, ids) {
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    console.log(`- ${chunk.length} seeded items (recycle bin)`);
    await c.call("POST", `/_apis/wit/workitemsdelete`, { body: { ids: chunk, destroy: false } });
  }
}

const field = (k, v) => (v === undefined ? [] : [{ op: "add", path: `/fields/${k}`, value: v }]);

function opsOf(item, parentId, people) {
  const tags = [TAG, item.tag].filter(Boolean).join("; ");
  const sprintPath =
    item.type === "Epic" || item.type === "Feature"
      ? iterationOf(item.release)
      : iterationOf(item.release, item.sprint);
  const ops = [
    ...field("System.Title", item.title),
    ...field("System.AreaPath", areaOf(item.team)),
    ...field("System.IterationPath", sprintPath),
    ...field("System.Tags", tags),
    ...field("System.AssignedTo", item.assignee === undefined ? undefined : people[item.assignee]),
  ];
  if (item.type === "Epic" || item.type === "Feature") {
    ops.push(
      ...field(
        "System.Description",
        `<p>${item.type === "Epic" ? "Product area" : "Feature"} of the online store: ${item.title.toLowerCase()}.</p>`,
      ),
      ...field("Microsoft.VSTS.Scheduling.StartDate", item.startDate && iso(item.startDate)),
      ...field("Microsoft.VSTS.Scheduling.TargetDate", item.targetDate && iso(item.targetDate)),
      ...field("Microsoft.VSTS.Common.ValueArea", "Business"),
    );
  }
  if (item.type === "Product Backlog Item") {
    ops.push(
      ...field("System.Description", `<p>${item.title}.</p>`),
      ...field(
        "Microsoft.VSTS.Common.AcceptanceCriteria",
        "<ul><li>Works on desktop and mobile</li><li>Covered by tests</li><li>Telemetry event added</li></ul>",
      ),
      ...field("Microsoft.VSTS.Scheduling.Effort", item.effort),
      ...field("Microsoft.VSTS.Common.BusinessValue", item.businessValue),
      ...field("Microsoft.VSTS.Common.ValueArea", item.valueArea),
      ...field("Microsoft.VSTS.Common.BacklogPriority", item.order),
    );
  }
  if (item.type === "Bug") {
    ops.push(
      ...field(
        "Microsoft.VSTS.TCM.ReproSteps",
        "<ol><li>Open the page</li><li>Repeat the action</li><li>See the error</li></ol>",
      ),
      ...field("Microsoft.VSTS.Scheduling.Effort", item.effort),
      ...field("Microsoft.VSTS.Common.Priority", item.priority),
      ...field("Microsoft.VSTS.Common.Severity", item.severity),
      ...field("Microsoft.VSTS.Common.BacklogPriority", item.order),
    );
  }
  if (item.type === "Task") {
    ops.push(
      ...field("Microsoft.VSTS.Common.Activity", item.activity),
      ...field("Microsoft.VSTS.Scheduling.RemainingWork", item.remaining),
    );
  }
  if (parentId)
    ops.push({
      op: "add",
      path: "/relations/-",
      value: {
        rel: "System.LinkTypes.Hierarchy-Reverse",
        url: `${BASE}/_apis/wit/workItems/${parentId}`,
      },
    });
  return ops;
}

/** Sends PATCH requests with $batch (≤200 per call); `done(k, body)` gets each answer. */
async function runBatch(c, requests, label, done) {
  for (let i = 0; i < requests.length; i += 200) {
    const chunk = requests.slice(i, i + 200);
    const body = chunk.map(({ uri, ops }) => ({
      method: "PATCH",
      uri: `${uri}?api-version=7.1`,
      headers: { "Content-Type": "application/json-patch+json" },
      body: ops,
    }));
    const res = await c.call("POST", `/_apis/wit/$batch`, { body });
    if (!res) continue; // dry run
    res.value.forEach((r, k) => {
      const parsed = typeof r.body === "string" ? JSON.parse(r.body) : r.body;
      if (r.code >= 300)
        throw new Error(
          `${label}: ${chunk[k].name} → ${r.code} ${parsed?.value?.Message ?? parsed?.message ?? JSON.stringify(parsed)}`.slice(
            0,
            400,
          ),
        );
      done?.(i + k, parsed);
    });
    console.log(`+ ${label} ${i + chunk.length}/${requests.length}`);
  }
}

/** Creates one level of items in their first state; sets `item.id`. */
async function createLevel(c, entries, people, label) {
  // $batch wants a distinct temporary id per new item.
  const requests = entries.map(({ item, parentId }, k) => ({
    name: `"${item.title}"`,
    uri: `/${enc(PROJECT)}/_apis/wit/workitems/$${enc(item.type)}`,
    ops: [{ op: "add", path: "/id", value: -(k + 1) }, ...opsOf(item, parentId, people)],
  }));
  await runBatch(c, requests, label, (k, body) => (entries[k].item.id = body.id));
}

/** Moves items out of their first state (a new item can only start there). */
async function setStates(c, items) {
  const moving = items.filter((i) => i.id && i.state !== "New" && i.state !== "To Do");
  const requests = moving.map((i) => ({
    name: `#${i.id}`,
    // In $batch, an update takes no project in its URI (with one: "Unsupported Batch operation").
    uri: `/_apis/wit/workitems/${i.id}`,
    ops: field("System.State", i.state),
  }));
  await runBatch(c, requests, "states");
}

async function createLinks(c, a, links) {
  for (const { pred, succ } of links) {
    if (!pred.id || !succ.id) continue;
    await a.patch(
      `/_apis/wit/workitems/${succ.id}`,
      [
        {
          op: "add",
          path: "/relations/-",
          value: {
            rel: "System.LinkTypes.Dependency-Reverse",
            url: `${BASE}/_apis/wit/workItems/${pred.id}`,
          },
        },
      ],
      { contentType: "application/json-patch+json" },
    );
  }
  console.log(`+ ${links.length} dependencies`);
}

// ---------------------------------------------------------------- report

function report(epics, links) {
  const features = epics.flatMap((e) => e.features);
  const reqs = features.flatMap((f) => f.children);
  const tasks = reqs.flatMap((r) => r.tasks);
  const count = (xs, t) => xs.filter((x) => x.type === t).length;
  console.log(
    `\nPlan: ${epics.length} Epics, ${features.length} Features, ${count(reqs, "Product Backlog Item")} PBIs, ` +
      `${count(reqs, "Bug")} Bugs, ${tasks.length} Tasks, ${links.length} dependencies ` +
      `(${epics.length + features.length + reqs.length + tasks.length} items).`,
  );
  for (const t of TEAMS) {
    for (const rn of t.releases) {
      const rel = releaseOf(rn);
      const mine = reqs.filter((r) => r.team === t.name && r.release === rn);
      const per = rel.sprints.map((s) =>
        mine.filter((r) => r.sprint === s).reduce((n, r) => n + (r.effort ?? 0), 0),
      );
      const states = {};
      for (const r of mine) states[r.state] = (states[r.state] ?? 0) + 1;
      console.log(
        `  ${t.name} ${rn}: ${mine.length} reqs, ${mine.filter((r) => !r.sprint).length} no sprint, ` +
          `current ${rel.sprints[currentIndex(rel)]?.name}; load ${per.join(" ")}; ${JSON.stringify(states)}`,
      );
    }
  }
  console.log(`  links: ${links.map((l) => l.kind).join(", ")}`);
}

// ---------------------------------------------------------------- main

async function main() {
  readEnvFile();
  const args = parseArgs(process.argv.slice(2));
  checkOrganization();
  const c = client({ auth: authOf("AZURE_DEVOPS_EXT_PAT"), dryRun: args.dryRun });
  const a = api(c);

  const epics = planBacklog();
  const links = planLinks(epics);
  report(epics, links);

  console.log(`\n${PROJECT}: teams and areas`);
  await ensureTeamsAndAreas(c, a);
  console.log(`\n${PROJECT}: iterations`);
  await ensureIterations(c, a, args.dryRun);

  console.log(`\n${PROJECT}: capacity`);
  const teamNames = TEAMS.map((t) => t.name);
  await seedCapacity(c, PROJECT, teamNames, ["Development", "Design"], args.dryRun);
  // The inherited project has a custom Activity value, UI (API-TEAM-21).
  const inherited = ["My Custom project Team"];
  await seedCapacity(
    c,
    "My Custom project",
    inherited,
    ["Development", "Design", "UI"],
    args.dryRun,
  );

  console.log(`\n${PROJECT}: work items`);
  const existing = await seededIds(a);
  if (existing.length && !args.reset) {
    console.log(`${existing.length} seeded items exist already: pass --reset to recreate them.`);
    return;
  }
  if (existing.length) await deleteSeeded(c, existing);

  const members = await c.call(
    "GET",
    `/_apis/projects/${enc(PROJECT)}/teams/${enc(`${PROJECT} Team`)}/members`,
  );
  const people = [...new Set((members.value ?? []).map((m) => m.identity.uniqueName))];
  while (people.length < 2) people.push(people[0]);

  await createLevel(
    c,
    epics.map((item) => ({ item })),
    people,
    "Epics",
  );
  const features = epics.flatMap((e) => e.features.map((item) => ({ item, parentId: e.id })));
  await createLevel(c, features, people, "Features");
  const reqs = features.flatMap(({ item: f }) =>
    f.children.map((item) => ({ item, parentId: f.id })),
  );
  await createLevel(c, reqs, people, "PBIs and Bugs");
  const tasks = reqs.flatMap(({ item: r }) =>
    r.tasks.map((t) => ({
      item: { ...t, team: r.team, release: r.release, sprint: r.sprint },
      parentId: r.id,
    })),
  );
  await createLevel(c, tasks, people, "Tasks");
  await setStates(c, [
    ...epics,
    ...features.map((f) => f.item),
    ...reqs.map((r) => r.item),
    ...tasks.map((t) => t.item),
  ]);
  await createLinks(c, a, links);

  console.log(
    `\n${c.writes()} write${c.writes() === 1 ? "" : "s"}${args.dryRun ? " would be sent" : " sent"}.`,
  );
  console.log(`Done${args.dryRun ? " (dry run)" : ""}.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
});
