import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import type { BacklogConfiguration, ListAnswer, ProcessWorkItemType } from "../src/core/answers";
import { allFixtureFiles, isErrorAnswer, loadFixture, PROJECT_SLUGS } from "./fixtures";

// Constitution I / 002/FR-010: the code names no work item type, state or level, and no
// process-specific field. Allowed: System.* fields, link type ids, category ids and the
// five state categories. The names come from the fixtures of all seven processes.

const ROOT = join(import.meta.dirname, "..");
const STATE_CATEGORIES = new Set(["Proposed", "InProgress", "Resolved", "Completed", "Removed"]);

function forbiddenNames(): Set<string> {
  const names = new Set<string>();
  for (const slug of PROJECT_SLUGS) {
    for (const t of loadFixture<ListAnswer<ProcessWorkItemType>>(
      `${slug}/process-workitemtypes.json`,
    ).value) {
      names.add(t.name);
      for (const s of t.states ?? []) names.add(s.name);
    }
  }
  for (const file of allFixtureFiles().filter((f) => f.endsWith("backlogconfiguration.json"))) {
    const bc = loadFixture<BacklogConfiguration>(file);
    if (isErrorAnswer(bc)) continue;
    for (const l of [...bc.portfolioBacklogs, bc.requirementBacklog, bc.taskBacklog])
      names.add(l.name);
  }
  for (const c of STATE_CATEGORIES) names.delete(c);
  return names;
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.(ts|tsx)$/.test(name) && !/\.(test|stories)\.tsx?$/.test(name) ? [full] : [];
  });
}

// The process fields constitution I allows by name, as an exception (owner, 2026-12-08).
const SHARED_FIELDS = new Set(['"Microsoft.VSTS.Common.StateChangeDate"']);

// Interface copy that happens to contain a state name of some process ("Open" is a state of one):
// the words are the action's, not the state's. Add to this list only with that reason.
const UI_COPY = new Set([
  // 021's age tooltip on a pull request card: how long it has been open, not a work item state.
  "`Open for ${text}`",
  '"Open in browser"',
  // 012's card quick action and id link: the action, not a state.
  '"Open details"',
  // 013's PR badge (story 4): the action on a pull request, not a work item state.
  "`Open !${pr.id} in Azure DevOps: ${pr.status}`",
  "`Open pull request !${pr.id}`",
  // 008's notification button (FR-005): the action, not a state.
  '"Open run in browser"',
  '"Open settings"',
  // 043's Release fit card: the name of its button, not a state.
  `'Finishing after Jan 9, the day work must end by: #104 in Sprint 3. "Open Split…" moves what you pick to another release.'`,
  // 024's finish notification (US2): a record of the coverage, not a work item state.
  '"New personal best!"',
  // 024's break modal button: the action on a run, not a state.
  '"Open run"',
  "`Open PR ${pullRequest.id}`",
  "`Open run ${String(run.id)} in Azure DevOps`",
  '"Open the organization once in a browser and sign in with the same account, then refresh."',
  "`Open ${c.org}`",
  // 008's pull request status (research R5): a PR's state, not a work item state.
  '"Ready to complete"',
  // 010's Now queue (story 2): the verb "review" of a pull request, not a work item state.
  '"Review"',
  // The Now queue's finish group: the user's own step on a card, not a work item state.
  '"Ready to be completed"',
  // 009's Review of a pull request (the pick, its title): the verb, not a work item state.
  '"Review a pull request"',
  "`Review !${pr.pullRequestId} ${pr.title}`",
  // The pick of how to review: the action "open", not a work item state.
  '"Open in a worktree"',
  // 010's track (story 3): the station of a pull request, not a work item state.
  '"Ready to merge"',
  // The short name of the track's last station, not a work item state.
  '"Done"',
  // 018's track (the board "Cards (spec 018)"): the names of the fifth station, not work item states.
  '"Ready to be merged"',
  '"Ready"',
  // 012's action bar: the verb "open" of a pull request, not a work item state.
  "`Open PR${pr}`",
  // 013's Branches button (story 2): the adjective of a branch to create, not a work item state.
  '"New branch"',
  // 040's sprint dialog: the adjective of a sprint to create, not a work item state.
  '"New sprint"',
  // 041's part of a move: the adjective of a copy to create, not a work item state.
  '"New copy"',
  "`New sprint ${String(index + 1)}`",
  // 017's menu titles (core/menu/catalog.ts): the verbs "open" and "review", not work item states.
  '"Open PR in Azure DevOps"',
  '"Open last CI run"',
  '"Review pull request…"',
  '"Open in Details panel"',
  '"Open in Sprint timeline"',
  '"Open in Azure DevOps"',
  '"Open work item in Details panel"',
  '"Open work item in Sprint timeline"',
  '"Open work item in Azure DevOps"',
  // 026's worktree menu entry and Details button: the action "open", not a work item state.
  '"Open in worktree"',
  '"Open worktree"',
  // 017's link pickers (approved board, section 2): the generic word "task" for the task level, not a type name.
  '"Tasks of the PR\'s work items"',
  "`Task of ${String(t.parentId)}`",
  // 055's menu header (FR-008): the generic words for the task and bug levels, not type names.
  '"Task"',
  '"Bug"',
  // 035: our own words for how the Capacity planner counts capacity (not process names).
  '"Task hours"',
  '"Remaining Work of each person\'s Tasks against their time."',
  '"Task hours needs the Activity and Remaining Work fields, and this process does not have both."',
  // 045: the Apply dialog's note on what the split was by (035's "Task hours" mode), not a type name.
  '"Split by each person\'s Task hours"',
  // 045: the Apply dialog's button that shows the planner's Changes log: the action, not a state.
  '"Open Changes"',
  // 052: the notification button that opens the pull request: the action, not a state.
  '"Open PR"',
  // 052 FR-007: the merged offer's button that opens the linked task: the generic word, not a type or state name.
  '"Open task"',
  // 052: words of a pull request card's event notes: comments "open", "new" comments, replies and commits.
  "`Open comments ${n.from} → ${n.to}`",
  "`New replies in ${n.count} of your comments`",
  '"New commits since your review"',
  // 049: links to the settings pages: the action "open", not a state.
  '"Open team iterations in Azure DevOps"',
  '"Open team areas in Azure DevOps"',
  '"Open iterations in Azure DevOps"',
  '"Open areas in Azure DevOps"',
  // 025 US5: the pick that adds a value to a naming list ("New <name>…"): the word "New", not a state name.
  '"New <name>…"',
  "`New ${s.name}`",
  "`New ${name}…`",
  // 052 T021: the status bar tooltip lines for the events: words, not state names.
  "`Open comments ${e.from} → ${e.to}`",
  '`New replies in ${plural(e.count, "of your comment", "of your comments")}`',
  '"New commits"',
  '"Review requested"',
  // 043: the button of a suggestion that opens the split dialog: the action, not a state name.
  '"Open Split…"',
  // 062: the tooltip of a filter whose values were not read: the verb, not a state name.
  "`Open ${name} to retry`",
]);

const LITERAL = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

describe("no process names in the code (constitution I, 002/FR-010)", () => {
  const names = [...forbiddenNames()];
  const patterns = names.map((n) => ({
    name: n,
    re: new RegExp(`(^|[^A-Za-z])${escape(n)}($|[^A-Za-z])`),
  }));

  it("knows the names of the seven processes", () => {
    expect(names.length).toBeGreaterThan(30);
  });

  // 041: the made-up families of the tests and stories, the one file there that writes each process's names.
  const scanned = sources(join(ROOT, "src"))
    .map((f) => relative(ROOT, f))
    .filter((f) => !f.endsWith("releaseFixture.ts"));

  // 012/SC-003: the details panel's code is in the scan.
  it.each([
    "src/core/details/",
    "src/core/menu/",
    "src/core/actions/",
    "src/commands/menu.ts",
    "src/store/detailsStore.ts",
    "src/views/detailsPanels.ts",
    "src/webview/details/",
  ])("scans %s", (path) => {
    expect(scanned.some((f) => f.split("\\").join("/").startsWith(path))).toBe(true);
  });

  it.each(scanned)("%s", (file) => {
    const literals = readFileSync(join(ROOT, file), "utf8").match(LITERAL) ?? [];
    const found = literals
      .filter((lit) => !UI_COPY.has(lit))
      .flatMap((lit) => {
        const hits = patterns.filter((p) => p.re.test(lit)).map((p) => `${p.name} in ${lit}`);
        if (/Microsoft\.VSTS\./.test(lit) && !SHARED_FIELDS.has(lit))
          hits.push(`process field in ${lit}`);
        return hits;
      });
    expect(found).toEqual([]);
  });
});
