// Builds a static progress page of the specs: one row per specs/<id>/ folder, with its tasks.md
// checkboxes counted per phase and the open tasks listed. GitHub Pages publishes it (pages.yml).
// Usage: node scripts/spec-dashboard.mjs [outDir]   (default: _site)
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const specsDir = join(root, "specs");
const outDir = join(root, process.argv[2] ?? "_site");
const repoUrl = "https://github.com/dzegarra/romeo-vscode-extension";

const read = (file) => (existsSync(file) ? readFileSync(file, "utf8") : undefined);

function git(...args) {
  try {
    return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

function parseTasks(text) {
  const phases = [];
  let phase;
  for (const line of text.split("\n")) {
    const heading = /^##\s+(.*)$/.exec(line);
    if (heading) {
      phase = { name: heading[1].trim(), tasks: [] };
      phases.push(phase);
      continue;
    }
    const task = /^\s*- \[( |x|X)\]\s+(.*)$/.exec(line);
    if (!task) continue;
    if (!phase) {
      phase = { name: "Tasks", tasks: [] };
      phases.push(phase);
    }
    const id = /^(T\d+[a-z]?)\b/.exec(task[2])?.[1] ?? "";
    phase.tasks.push({ done: task[1] !== " ", id, text: task[2].slice(id.length).trim() });
  }
  return phases.filter((p) => p.tasks.length > 0);
}

function readSpec(dir) {
  const path = join(specsDir, dir);
  const spec = read(join(path, "spec.md")) ?? "";
  const tasksText = read(join(path, "tasks.md"));
  const title =
    /^# (?:Feature Specification:\s*)?(.+)$/m.exec(spec)?.[1]?.trim() ??
    dir.replace(/^\d+[a-z]?-/, "").replaceAll("-", " ");
  const status = /^\*\*Status\*\*:\s*(.+)$/m.exec(spec)?.[1]?.trim() ?? "";
  const phases = tasksText ? parseTasks(tasksText) : [];
  const tasks = phases.flatMap((p) => p.tasks);
  const done = tasks.filter((t) => t.done).length;
  let stage;
  if (!existsSync(join(path, "plan.md"))) stage = "specify";
  else if (!tasksText) stage = "tasks";
  else if (done === tasks.length) stage = "done";
  else if (done === 0) stage = "todo";
  else stage = "doing";
  const updated = git("log", "-1", "--format=%cs", "--", `specs/${dir}`);
  return { dir, title, status, phases, total: tasks.length, done, stage, updated };
}

const escape = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

// Enough Markdown for one task line: code spans, bold, links (text only).
const inline = (s) =>
  escape(s)
    .replaceAll(/`([^`]+)`/g, "<code>$1</code>")
    .replaceAll(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replaceAll(/\[([^\]]+)\]\([^)]+\)/g, "$1");

const stageLabel = {
  specify: "Plan next",
  tasks: "Tasks next",
  todo: "Not started",
  doing: "In progress",
  done: "Done",
};

const pct = (done, total) => (total === 0 ? 0 : Math.round((done / total) * 100));

function renderSpec(s) {
  const open = s.phases
    .map((p) => {
      const left = p.tasks.filter((t) => !t.done);
      const n = p.tasks.length - left.length;
      const items = left
        .map((t) => `<li><span class="tid">${escape(t.id)}</span> ${inline(t.text)}</li>`)
        .join("");
      return `<div class="phase${left.length === 0 ? " complete" : ""}">
        <div class="phase-head"><span>${inline(p.name)}</span><span class="count">${n}/${p.tasks.length}</span></div>
        ${items ? `<ul>${items}</ul>` : ""}
      </div>`;
    })
    .join("");
  const p = pct(s.done, s.total);
  const link = `${repoUrl}/tree/main/specs/${encodeURIComponent(s.dir)}`;
  return `<details class="spec" data-stage="${s.stage}">
    <summary>
      <span class="num">${escape(s.dir.split("-")[0])}</span>
      <span class="name"><span class="title">${escape(s.title)}</span>${
        s.status ? `<span class="status">${inline(s.status)}</span>` : ""
      }</span>
      <span class="chip ${s.stage}">${stageLabel[s.stage]}</span>
      <span class="bar" title="${p}%"><span style="width:${p}%"></span></span>
      <span class="count">${s.done}/${s.total}</span>
    </summary>
    <div class="body">
      <div class="meta"><a href="${link}">specs/${escape(s.dir)}</a>${
        s.updated ? ` · last change ${s.updated}` : ""
      }</div>
      ${open || '<p class="meta">No tasks yet.</p>'}
    </div>
  </details>`;
}

function render(specs) {
  const total = specs.reduce((n, s) => n + s.total, 0);
  const done = specs.reduce((n, s) => n + s.done, 0);
  const specsDone = specs.filter((s) => s.stage === "done").length;
  const commit = git("rev-parse", "--short", "HEAD");
  const counts = Object.fromEntries(
    Object.keys(stageLabel).map((k) => [k, specs.filter((s) => s.stage === k).length]),
  );
  const filters = [["all", "All", specs.length]]
    .concat(Object.entries(stageLabel).map(([k, label]) => [k, label, counts[k]]))
    .filter(([, , n]) => n > 0)
    .map(
      ([k, label, n]) =>
        `<button type="button" data-filter="${k}"${k === "all" ? ' aria-pressed="true"' : ""}>${label} <span>${n}</span></button>`,
    )
    .join("");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Romeo · Spec progress</title>
<style>
:root { color-scheme: light dark; --bg:#f7f7f8; --card:#fff; --fg:#1d1d1f; --muted:#6b6b73; --line:#e4e4e8;
  --track:#e9e9ee; --accent:#2f6fde; --done:#1f8a4c; --doing:#b7791f; --todo:#8a8a94; }
@media (prefers-color-scheme: dark) { :root { --bg:#141416; --card:#1c1c20; --fg:#ececf0; --muted:#9a9aa5;
  --line:#2c2c33; --track:#2c2c33; --accent:#6aa0ff; --done:#4cc77f; --doing:#e0a54a; --todo:#8a8a94; } }
* { box-sizing: border-box; }
body { margin:0; background:var(--bg); color:var(--fg); font:14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { max-width:960px; margin:0 auto; padding:32px 20px 64px; }
h1 { font-size:22px; margin:0 0 4px; }
.sub { color:var(--muted); margin:0 0 24px; }
.sub a, .meta a { color:var(--accent); }
.kpis { display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:12px; margin-bottom:20px; }
.kpi { background:var(--card); border:1px solid var(--line); border-radius:10px; padding:14px 16px; }
.kpi b { display:block; font-size:24px; font-variant-numeric:tabular-nums; }
.kpi span { color:var(--muted); }
.filters { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px; }
.filters button { font:inherit; color:var(--fg); background:var(--card); border:1px solid var(--line);
  border-radius:999px; padding:3px 12px; cursor:pointer; }
.filters button span { color:var(--muted); }
.filters button[aria-pressed="true"] { border-color:var(--accent); color:var(--accent); }
.spec { background:var(--card); border:1px solid var(--line); border-radius:10px; margin-bottom:6px; }
.spec[hidden] { display:none; }
summary { display:grid; grid-template-columns:44px 1fr auto 140px 56px; align-items:center; gap:12px;
  padding:10px 14px; cursor:pointer; list-style:none; }
summary::-webkit-details-marker { display:none; }
.num { color:var(--muted); font-variant-numeric:tabular-nums; }
.name { min-width:0; }
.title { display:block; font-weight:600; }
.status { display:block; color:var(--muted); font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.chip { font-size:12px; padding:1px 8px; border-radius:999px; border:1px solid currentColor; white-space:nowrap; }
.chip.done { color:var(--done); } .chip.doing { color:var(--doing); }
.chip.todo, .chip.specify, .chip.tasks { color:var(--todo); }
.bar { height:6px; background:var(--track); border-radius:3px; overflow:hidden; }
.bar span { display:block; height:100%; background:var(--accent); }
.spec[data-stage="done"] .bar span { background:var(--done); }
.count { text-align:right; color:var(--muted); font-variant-numeric:tabular-nums; }
.body { border-top:1px solid var(--line); padding:10px 14px 14px; }
.meta { color:var(--muted); font-size:12px; margin:0 0 8px; }
.phase { margin-top:8px; }
.phase-head { display:flex; justify-content:space-between; font-weight:600; }
.phase.complete .phase-head { color:var(--muted); font-weight:400; }
.phase ul { margin:4px 0 0; padding-left:18px; }
.phase li { margin:2px 0; }
.tid { color:var(--muted); font-variant-numeric:tabular-nums; }
code { font:12px ui-monospace, SFMono-Regular, Menlo, monospace; background:var(--track); padding:0 4px; border-radius:4px; }
@media (max-width:640px) { summary { grid-template-columns:36px 1fr 48px; } .chip, .bar { display:none; } }
</style>
</head>
<body>
<main>
  <h1>Spec progress</h1>
  <p class="sub">Tasks checked in each <code>specs/*/tasks.md</code> of <a href="${repoUrl}">romeo-vscode-extension</a>${
    commit ? ` at <a href="${repoUrl}/commit/${commit}">${commit}</a>` : ""
  }.</p>
  <div class="kpis">
    <div class="kpi"><b>${specsDone}/${specs.length}</b><span>specs done</span></div>
    <div class="kpi"><b>${done}/${total}</b><span>tasks done (${pct(done, total)}%)</span></div>
    <div class="kpi"><b>${total - done}</b><span>tasks open</span></div>
  </div>
  <div class="filters" role="group" aria-label="Filter by stage">${filters}</div>
  ${specs.map(renderSpec).join("\n")}
</main>
<script>
const buttons = document.querySelectorAll(".filters button");
for (const b of buttons) b.addEventListener("click", () => {
  for (const o of buttons) o.setAttribute("aria-pressed", String(o === b));
  for (const s of document.querySelectorAll(".spec"))
    s.hidden = b.dataset.filter !== "all" && s.dataset.stage !== b.dataset.filter;
});
</script>
</body>
</html>
`;
}

const dirs = readdirSync(specsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && /^\d/.test(d.name))
  .map((d) => d.name)
  .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
const specs = dirs.map(readSpec);
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "index.html"), render(specs));
console.log(`Wrote ${join(outDir, "index.html")} (${specs.length} specs).`);
