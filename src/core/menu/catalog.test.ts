import { readFileSync, writeFileSync } from "node:fs";
import { linkPackageMenus } from "../planner/linkMenu";
import { assignPackageMenus } from "../planner/people/assignMenu";
import { releasePackageMenus } from "../planner/releaseMenu";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ACTION_CATALOG,
  MENU_HEADERS,
  SUBMENUS,
  entriesFor,
  headersFor,
  menuSectionsFor,
  packageMenus,
  submenuCommandId,
  titleOf,
  whenClause,
} from "./catalog";
import type { MenuFlags, MenuTarget } from "./target";
// Read from disk below; imported so that `vitest --changed` runs this file when it changes.
import "../../../package.json";

const PACKAGE = join(import.meta.dirname, "..", "..", "..", "package.json");

interface Contributes {
  commands: { command: string }[];
  menus: Record<string, { command: string }[]>;
  submenus?: { id: string; label: string }[];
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
  contributes.menus["webview/context"] = menus.context as { command: string }[];
  contributes.submenus = menus.submenus;
  for (const [id, items] of Object.entries(menus.submenuMenus)) contributes.menus[id] = items;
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
        MENU_HEADERS.length +
        linkPackageMenus().commands.length +
        assignPackageMenus().commands.length +
        releasePackageMenus().commands.length,
    );
    const hidden = new Set(palette.map((p) => p.command));
    for (const e of ACTION_CATALOG)
      if (e.command.startsWith("romeo-azdo.menu.")) expect(hidden.has(e.command)).toBe(true);
  });
});

describe("submenus (055)", () => {
  const menus = packageMenus();
  const WEBVIEW = "webviewId =~";

  it("declares the five submenus and one menu each", () => {
    expect(menus.submenus.map((s) => s.label)).toEqual([
      "Work item",
      "Branch",
      "Link",
      "Team rules",
      "Copy",
    ]);
    for (const { id } of SUBMENUS) expect(menus.submenuMenus[submenuCommandId(id)]).toBeDefined();
  });

  it("shows a submenu only when one of its entries applies (FR-005)", () => {
    for (const { id } of SUBMENUS) {
      const item = menus.context.find((c) => "submenu" in c && c.submenu === submenuCommandId(id));
      const inside = menus.submenuMenus[submenuCommandId(id)] ?? [];
      const clauses = (when: string) => when.split(" || ").map((c) => c.split(" && "));
      const own = clauses(item?.when ?? "");
      const entries = clauses(inside.map((i) => i.when).join(" || "));
      // The item holds exactly when one of its entries does: each of its clauses is an entry's,
      // and each entry's clause implies one of its clauses.
      for (const c of own) expect(entries.map((e) => e.join(" && "))).toContain(c.join(" && "));
      for (const e of entries) expect(own.some((c) => c.every((a) => e.includes(a)))).toBe(true);
      expect(item?.when).toContain(WEBVIEW);
    }
  });

  it("loses no entry, title, command or condition (SC-003)", () => {
    for (const e of ACTION_CATALOG) {
      const top = menus.context.filter((c) => "command" in c && c.command === e.command);
      const inside = Object.values(menus.submenuMenus)
        .flat()
        .filter((c) => c.command === e.command);
      expect(top.length + inside.length, e.action).toBeGreaterThan(0);
      expect(menus.commands.find((c) => c.command === e.command)?.title).toBe(e.title);
      const whens = [...top, ...inside].map((c) => c.when).join(" || ");
      for (const clause of e.clauses) {
        const text = whenClause({ ...e, clauses: [clause] });
        expect(whens, e.action).toContain(text);
      }
    }
  });
});

describe("menu layouts (FR-002, FR-003, FR-006)", () => {
  const sections = (t: MenuTarget, f: MenuFlags) =>
    menuSectionsFor(t, f).map((s) => ({
      title: s.title,
      titles: s.entries.map((e) => titleOf(e, f)),
    }));
  const ALL: MenuFlags = {
    ...REQUIREMENT_FLAGS,
    hasFill: true,
    hasFix: true,
    canSnooze: true,
    hasSnoozed: true,
    canCreateBranch: true,
    canCheckout: true,
    canOpenWorktree: true,
    canRemoveWorktree: true,
  };

  it("work item: top level, then Branch, Link, Team rules, Copy", () => {
    expect(sections(wi("requirement"), ALL)).toEqual([
      {
        title: undefined,
        titles: [
          "Open in Details panel",
          "Open in Sprint timeline",
          "Open in Azure DevOps",
          "Change state…",
          "Assign to…",
          "Fill field value…",
          "Add task…",
        ],
      },
      {
        title: "Branch",
        titles: [
          "Create branch for work item…",
          "Create pull request",
          "Checkout branch",
          "Open in worktree",
          "Pull latest changes",
          "Rebase over main",
          "Remove worktree",
          "Delete branch…",
        ],
      },
      {
        title: "Link",
        titles: [
          "Link to a PR…",
          "Link branch to a task…",
          "Link branch to a work item…",
          "Add a predecessor by ID…",
          "Add a successor by ID…",
        ],
      },
      {
        title: "Team rules",
        titles: [
          "Fix a broken team rule…",
          "Snooze a team rule alert…",
          "Unsnooze team rule alerts",
        ],
      },
      { title: "Copy", titles: ["Copy ID and title", "Copy ID", "Copy link"] },
    ]);
  });

  it("at most 11 top-level rows for a work item (SC-001)", () => {
    const rows = sections(wi("requirement"), ALL);
    expect(rows[0]?.titles.length).toBeLessThanOrEqual(7);
    expect(rows.length - 1 + (rows[0]?.titles.length ?? 0)).toBeLessThanOrEqual(11);
  });

  it("no Team rules without an alert; another project: Open and Copy only", () => {
    expect(sections(wi("requirement"), REQUIREMENT_FLAGS).map((s) => s.title)).not.toContain(
      "Team rules",
    );
    expect(sections(wi("requirement"), { ...ALL, sameProject: false })).toEqual([
      {
        title: undefined,
        titles: ["Open in Details panel", "Open in Azure DevOps"],
      },
      { title: "Copy", titles: ["Copy ID and title", "Copy ID", "Copy link"] },
    ]);
  });

  it("a branch target stays flat", () => {
    const branch: MenuTarget = { kind: "branch", repoId: "r", name: "f/24", workItem: 24 };
    const flags: MenuFlags = { canCheckout: true, canLinkBranch: true, canDeleteBranch: true };
    const result = sections(branch, flags);
    expect(result).toHaveLength(1);
    expect(result[0]?.titles).toEqual([
      "Checkout branch",
      "Link branch to a task…",
      "Link branch to a work item…",
      "Delete branch…",
    ]);
    const clauses = packageMenus().context.filter(
      (c) => "command" in c && c.command === "romeo-azdo.menu.checkout",
    );
    expect(clauses).toHaveLength(1);
  });

  it("the three views get the same menu for the same target (SC-002)", () => {
    // The menu is generated once for the three webviews: every item's `when` names all three.
    for (const c of packageMenus().context)
      if (c.when.includes("adoKind == 'workItem'") || c.when.includes("adoKind == 'pullRequest'"))
        expect(c.when).toContain("romeo-azdo\\.myWork|romeo-azdo\\.details|romeo-azdo\\.timeline");
  });

  it("my PR: own actions on top, then Work item, Branch, Link, Team rules, Copy", () => {
    const pr: MenuTarget = { kind: "pullRequest", key: "r/57", id: 57, workItems: [24] };
    const flags: MenuFlags = {
      prOpen: true,
      prMine: true,
      prReady: true,
      onTimeline: true,
      isCurrent: true,
      canLinkBranch: true,
      canSnooze: true,
      hasSnoozed: true,
    };
    expect(sections(pr, flags)).toEqual([
      { title: undefined, titles: ["Open PR in Azure DevOps", "Complete pull request…"] },
      {
        title: "Work item",
        titles: [
          "Open work item in Details panel",
          "Open work item in Sprint timeline",
          "Open work item in Azure DevOps",
        ],
      },
      { title: "Branch", titles: ["Pull latest changes"] },
      {
        title: "Link",
        titles: ["Link to a work item…", "Link branch to a task…", "Link branch to a work item…"],
      },
      {
        title: "Team rules",
        titles: ["Snooze a team rule warning…", "Unsnooze team rule alerts"],
      },
      { title: "Copy", titles: ["Copy ID and title", "Copy link"] },
    ]);
  });

  it("a PR with no work item has no Work item submenu; a PR I review", () => {
    const pr: MenuTarget = { kind: "pullRequest", key: "r/9", id: 9, workItems: [] };
    const result = sections(pr, { prOpen: true, prReview: true });
    expect(result.map((s) => s.title)).toEqual([undefined, "Link", "Copy"]);
    expect(result[0]?.titles).toEqual([
      "Open PR in Azure DevOps",
      "Review pull request…",
      "Vote on pull request…",
    ]);
  });

  it("each section's groups line up with its entries", () => {
    for (const s of menuSectionsFor(wi("requirement"), ALL))
      expect(s.groups).toHaveLength(s.entries.length);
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

describe("menu header (055/FR-008)", () => {
  it("names the kind, and a work item's backlog level, in one greyed first row", () => {
    expect(headersFor(wi("requirement"))).toEqual(["Work item"]);
    expect(headersFor(wi("portfolio"))).toEqual(["Work item"]);
    expect(headersFor(wi("other"))).toEqual(["Work item"]);
    expect(headersFor(wi("task"))).toEqual(["Task"]);
    expect(headersFor(wi("bug"))).toEqual(["Bug"]);
    expect(headersFor({ kind: "pullRequest", key: "r/7", id: 7, workItems: [] })).toEqual([
      "Pull request",
    ]);
    expect(headersFor({ kind: "branch", repoId: "r", name: "main" })).toEqual(["Branch"]);
  });

  it("sits first, cannot run and stays out of the palette", () => {
    const { commands, context, palette } = packageMenus();
    for (const { command } of MENU_HEADERS) {
      expect(commands.find((c) => c.command === command)?.enablement).toBe("false");
      expect(palette.find((p) => p.command === command)?.when).toBe("false");
      const groups = context.map((c) => c.group).sort();
      expect(context.find((c) => "command" in c && c.command === command)?.group).toBe(groups[0]);
    }
  });
});
