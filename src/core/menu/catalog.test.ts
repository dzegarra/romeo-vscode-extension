import { readFileSync, writeFileSync } from "node:fs";
import { linkPackageMenus } from "../planner/linkMenu";
import { assignPackageMenus } from "../planner/people/assignMenu";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ACTION_CATALOG, entriesFor, packageMenus, titleOf, whenClause } from "./catalog";
import type { MenuFlags, MenuTarget } from "./target";

const PACKAGE = join(import.meta.dirname, "..", "..", "..", "package.json");

interface Contributes {
  commands: { command: string }[];
  menus: Record<string, { command: string }[]>;
}

const owned = new Set(ACTION_CATALOG.map((e) => e.command));
const isOwned = (command: string) => owned.has(command) || command.startsWith("romeo-azdo.menu.");

/** package.json with the parts of the catalogue replaced (other commands and menus kept in place). */
function withCatalogue(text: string): string {
  const json = JSON.parse(text) as { contributes: Contributes };
  const menus = packageMenus();
  const { contributes } = json;
  const byCommand = new Map(menus.commands.map((c) => [c.command, c]));
  const existing = new Set(contributes.commands.map((c) => c.command));
  contributes.commands = [
    ...contributes.commands
      .filter((c) => !isOwned(c.command) || byCommand.has(c.command))
      .map((c) => (byCommand.has(c.command) ? { ...c, ...byCommand.get(c.command) } : c)),
    ...menus.commands.filter((c) => !existing.has(c.command)),
  ];
  const hidden = new Set(menus.palette.map((p) => p.command));
  const palette = (contributes.menus["commandPalette"] ?? []).filter(
    (p) => !isOwned(p.command) || hidden.has(p.command),
  );
  const present = new Set(palette.map((p) => p.command));
  contributes.menus["commandPalette"] = [
    ...palette,
    ...menus.palette.filter((p) => !present.has(p.command)),
  ];
  contributes.menus["webview/context"] = menus.context;
  return `${JSON.stringify(json, null, 2)}\n`;
}

describe("package.json", () => {
  it("has the commands and the right-click menu of the catalogue", () => {
    const text = readFileSync(PACKAGE, "utf8");
    const expected = withCatalogue(text);
    if (process.env["UPDATE_MENUS"] === "1") {
      writeFileSync(PACKAGE, expected);
      return;
    }
    expect(text, "run UPDATE_MENUS=1 npx vitest run src/core/menu/catalog.test.ts").toBe(expected);
  });

  it("registers no menu command twice and hides the new ones from the palette", () => {
    const { commands, palette } = packageMenus();
    expect(new Set(commands.map((c) => c.command)).size).toBe(
      ACTION_CATALOG.length +
        linkPackageMenus().commands.length +
        assignPackageMenus().commands.length,
    );
    const hidden = new Set(palette.map((p) => p.command));
    for (const e of ACTION_CATALOG)
      if (e.command.startsWith("romeo-azdo.menu.")) expect(hidden.has(e.command)).toBe(true);
  });
});

describe("ACTION_CATALOG", () => {
  it("has one command per entry, except the two copy-link entries' distinct commands", () => {
    expect(owned.size).toBe(ACTION_CATALOG.length);
  });

  it("writes when clauses VS Code reads, scoped to the three webviews", () => {
    const complete = ACTION_CATALOG.find((e) => e.action === "completePullRequest");
    expect(complete && whenClause(complete)).toBe(
      "webviewId =~ /^(romeo-azdo\\.myWork|romeo-azdo\\.details|romeo-azdo\\.timeline)$/ && adoKind == 'pullRequest' && adoPrOpen && adoPrMine && !adoPrDraft && adoPrReady && !adoPrAuto",
    );
  });

  it("names no type, state or field of a process (constitution I)", () => {
    for (const e of ACTION_CATALOG)
      expect(`${e.title} ${whenClause(e)}`).not.toMatch(/\b(PBI|Bug|Epic|Feature|Story|Issue)\b/);
  });
});

const wi = (level: "portfolio" | "requirement" | "bug" | "task" | "other"): MenuTarget => ({
  kind: "workItem",
  id: 24,
  level,
  typeName: "Type",
});
const titles = (target: MenuTarget, flags: MenuFlags) =>
  entriesFor(target, flags).map((e) => titleOf(e, flags));

const REQUIREMENT_FLAGS: MenuFlags = {
  sameProject: true,
  hasStateList: true,
  canAddTask: true,
  canHaveDependencies: true,
  onTimeline: true,
  isCurrent: true,
  canRebase: true,
  canCreatePullRequest: true,
  canLinkBranch: true,
  canDeleteBranch: true,
  defaultBranch: "main",
};

describe("Fill field value… (029 FR-007)", () => {
  it("is offered, after Assign to…, only when the item has a fill entry", () => {
    const flags: MenuFlags = { sameProject: true, hasFill: true };
    expect(titles(wi("bug"), flags)).toContain("Fill field value…");
    expect(titles(wi("bug"), { sameProject: true })).not.toContain("Fill field value…");
    expect(titles(wi("bug"), { hasFill: true })).not.toContain("Fill field value…");
    expect(titles(wi("bug"), flags).indexOf("Fill field value…")).toBeGreaterThan(
      titles(wi("bug"), flags).indexOf("Assign to…"),
    );
  });
});

describe("entriesFor (board section 1)", () => {
  it("a requirement with its branch checked out here, no PR, on the timeline", () => {
    expect(titles(wi("requirement"), REQUIREMENT_FLAGS)).toEqual([
      "Open in Details panel",
      "Open in Sprint timeline",
      "Open in Azure DevOps",
      "Copy ID and title",
      "Copy ID",
      "Copy link",
      "Change state…",
      "Assign to…",
      "Add task…",
      "Create pull request",
      "Pull latest changes",
      "Rebase over main",
      "Link to a PR…",
      "Link branch to a task…",
      "Link branch to a work item…",
      "Add a predecessor by ID…",
      "Add a successor by ID…",
      "Delete branch…",
    ]);
  });

  it("a task with no branch, not on the timeline", () => {
    expect(
      titles(wi("task"), { sameProject: true, hasStateList: true, canCreateBranch: true }),
    ).toEqual([
      "Open in Details panel",
      "Open in Azure DevOps",
      "Copy ID and title",
      "Copy ID",
      "Copy link",
      "Change state…",
      "Assign to…",
      "Create branch for work item…",
      "Link to a PR…",
    ]);
  });

  it("a higher level", () => {
    expect(
      titles(wi("portfolio"), { sameProject: true, hasStateList: true, onTimeline: true }),
    ).toEqual([
      "Open in Details panel",
      "Open in Sprint timeline",
      "Open in Azure DevOps",
      "Copy ID and title",
      "Copy ID",
      "Copy link",
      "Change state…",
      "Assign to…",
      "Link to a PR…",
    ]);
  });

  it("an item of another project: only Open and Copy, whatever the flags say", () => {
    expect(titles(wi("requirement"), { ...REQUIREMENT_FLAGS, sameProject: false })).toEqual([
      "Open in Details panel",
      "Open in Azure DevOps",
      "Copy ID and title",
      "Copy ID",
      "Copy link",
    ]);
  });

  it("hides, never disables: nothing known gives the entries that need nothing", () => {
    expect(titles(wi("other"), {})).toEqual([
      "Open in Details panel",
      "Open in Azure DevOps",
      "Copy ID and title",
      "Copy ID",
      "Copy link",
    ]);
  });

  it("my PR: open, ready, failed run, one work item, branch checked out", () => {
    const pr: MenuTarget = { kind: "pullRequest", key: "r/57", id: 57, workItems: [24] };
    expect(
      titles(pr, {
        prOpen: true,
        prMine: true,
        prReady: true,
        prCiFailed: true,
        hasRun: true,
        onTimeline: true,
        isCurrent: true,
        canRebase: true,
        canLinkBranch: true,
        defaultBranch: "main",
      }),
    ).toEqual([
      "Open PR in Azure DevOps",
      "Open last CI run",
      "Why did the CI fail?",
      "Complete pull request…",
      "Open work item in Details panel",
      "Open work item in Sprint timeline",
      "Open work item in Azure DevOps",
      "Copy ID and title",
      "Copy link",
      "Pull latest changes",
      "Rebase over main",
      "Link to a work item…",
      "Link branch to a task…",
      "Link branch to a work item…",
    ]);
  });

  it("a PR I review, two work items, branch not checked out", () => {
    const pr: MenuTarget = { kind: "pullRequest", key: "r/61", id: 61, workItems: [24, 31] };
    expect(titles(pr, { prOpen: true, prReview: true, canCheckout: true })).toEqual([
      "Open PR in Azure DevOps",
      "Review pull request…",
      "Vote on pull request…",
      "Open work item in Details panel",
      "Open work item in Azure DevOps",
      "Copy ID and title",
      "Copy link",
      "Checkout branch",
      "Link to a work item…",
    ]);
  });

  it("a branch row: checked out and no PR; not checked out", () => {
    const branch: MenuTarget = { kind: "branch", repoId: "r", name: "feature/24-x", workItem: 24 };
    expect(
      titles(branch, {
        isCurrent: true,
        canRebase: true,
        canCreatePullRequest: true,
        canLinkBranch: true,
        canDeleteBranch: true,
        defaultBranch: "main",
      }),
    ).toEqual([
      "Create pull request",
      "Pull latest changes",
      "Rebase over main",
      "Link branch to a task…",
      "Link branch to a work item…",
      "Delete branch…",
    ]);
    expect(
      titles(branch, { canCheckout: true, canLinkBranch: true, canDeleteBranch: true }),
    ).toEqual([
      "Checkout branch",
      "Link branch to a task…",
      "Link branch to a work item…",
      "Delete branch…",
    ]);
  });

  it("a PR menu offers no work item entry when it has no work item", () => {
    const pr: MenuTarget = { kind: "pullRequest", key: "r/9", id: 9, workItems: [] };
    expect(titles(pr, { prOpen: true })).toEqual([
      "Open PR in Azure DevOps",
      "Copy ID and title",
      "Copy link",
      "Link to a work item…",
    ]);
  });

  it("the other PR states keep their 008 conditions", () => {
    const pr: MenuTarget = { kind: "pullRequest", key: "r/9", id: 9, workItems: [] };
    const mine = { prOpen: true, prMine: true };
    const has = (f: MenuFlags, title: string) => titles(pr, f).includes(title);
    expect(has({ ...mine, prDraft: true }, "Publish pull request…")).toBe(true);
    expect(has(mine, "Complete pull request when policies pass…")).toBe(true);
    expect(has({ ...mine, prReady: true }, "Complete pull request when policies pass…")).toBe(
      false,
    );
    expect(has({ ...mine, prAuto: true }, "Cancel auto-complete…")).toBe(true);
    expect(has({ prOpen: true, prMine: false, prDraft: true }, "Publish pull request…")).toBe(
      false,
    );
  });
});

describe("titleOf", () => {
  it("names the default branch in Rebase, and keeps the static title without one", () => {
    const rebase = ACTION_CATALOG.find((e) => e.action === "rebase");
    if (!rebase) throw new Error("no rebase entry");
    expect(titleOf(rebase, { defaultBranch: "develop" })).toBe("Rebase over develop");
    expect(titleOf(rebase, {})).toBe("Rebase over the default branch");
  });
});
