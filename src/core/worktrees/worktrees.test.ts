import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { worktreePath } from "../reviews/worktree";
import {
  decideCheckout,
  detailsToOpen,
  emptyParentCandidates,
  findWorktree,
  hasUncommittedChanges,
  mainWorktreeFolder,
  worktreeOpenAction,
  parseCheckoutMode,
  parseSetupMarker,
  parseWorktreeList,
  removableWorktrees,
  removalBlocker,
  shortenHome,
  worktreeFolderTree,
  globBase,
  globToRegExp,
  matchGlobs,
  safeGlob,
  samePath,
  serializeSetupMarker,
  windowWorktree,
  type Worktree,
  worktreeDescription,
  worktreeStatusBarView,
  worktreeDetail,
  worktreeLabel,
  worktreesRoot,
} from "./worktrees";

/** A test path as the code sees it on this OS (with a drive on Windows): the code uses native paths. */
const abs = (p: string): string => path.resolve(p);

const PORCELAIN = `worktree /home/dev/work/User_Interface
HEAD 1111111111111111111111111111111111111111
branch refs/heads/develop

worktree /home/dev/work/User_Interface.worktrees/feature/fui-apps-artificial-lift/59260-adjust-rest-dialogs
HEAD 2222222222222222222222222222222222222222
branch refs/heads/feature/fui-apps-artificial-lift/59260-adjust-rest-dialogs

worktree /home/dev/work/detached
HEAD 3333333333333333333333333333333333333333
detached

worktree /home/dev/work/bare.git
bare

worktree /home/dev/work/gone
HEAD 4444444444444444444444444444444444444444
branch refs/heads/feature/gone
locked reason here
prunable gitdir file points to non-existent location
`;

describe("parseWorktreeList", () => {
  const list = parseWorktreeList(PORCELAIN) as [Worktree, Worktree, Worktree, Worktree, Worktree];

  it("reads the path and branch of a normal entry", () => {
    expect(list).toHaveLength(5);
    expect(list[0]).toMatchObject({
      path: "/home/dev/work/User_Interface",
      branch: "develop",
      bare: false,
    });
    expect(list[1].branch).toBe("feature/fui-apps-artificial-lift/59260-adjust-rest-dialogs");
  });

  it("flags detached, bare, locked and prunable entries", () => {
    expect(list[2].detached).toBe(true);
    expect(list[2].branch).toBeUndefined();
    expect(list[3].bare).toBe(true);
    expect(list[3].branch).toBeUndefined();
    expect(list[4]).toMatchObject({ prunable: true, locked: true, branch: "feature/gone" });
  });

  it("handles CRLF, paths with spaces and empty output", () => {
    expect(
      parseWorktreeList("worktree C:/my repo\r\nHEAD abc\r\nbranch refs/heads/x\r\n\r\n"),
    ).toEqual([
      {
        path: "C:/my repo",
        head: "abc",
        branch: "x",
        bare: false,
        detached: false,
        prunable: false,
        locked: false,
      },
    ]);
    expect(parseWorktreeList("")).toEqual([]);
  });
});

describe("findWorktree", () => {
  const list = parseWorktreeList(PORCELAIN) as [Worktree, Worktree, Worktree, Worktree, Worktree];

  it("finds the worktree of a branch", () => {
    expect(findWorktree(list, "develop")?.path).toBe("/home/dev/work/User_Interface");
  });

  it("ignores the folder open in this window and prunable entries", () => {
    expect(findWorktree(list, "develop", ["/home/dev/work/User_Interface/"])).toBeUndefined();
    expect(findWorktree(list, "feature/gone")).toBeUndefined();
    expect(findWorktree(list, "nope")).toBeUndefined();
  });
});

describe("samePath", () => {
  it("ignores trailing slashes and dot segments", () => {
    expect(samePath("/a/b/", "/a/b")).toBe(true);
    expect(samePath("/a/b/../b", "/a/b")).toBe(true);
    expect(samePath("/a/b", "/a/c")).toBe(false);
  });
});

describe("mainWorktreeFolder", () => {
  const entry = (folder: string, extra: Partial<Worktree> = {}): Worktree => ({
    path: folder,
    bare: false,
    detached: false,
    prunable: false,
    locked: false,
    ...extra,
  });
  const current = "/dev/app.worktrees/feature/x/1-a";
  const list = [
    entry("/dev/app", { branch: "develop" }),
    entry(current, { branch: "feature/x/1-a" }),
  ];

  it("is the main working tree, also from a worktree", () => {
    expect(mainWorktreeFolder(list, current)).toBe("/dev/app");
  });

  it("keeps new worktrees next to the main repository instead of nesting them", () => {
    expect(worktreePath(mainWorktreeFolder(list, current), "feature/y/2-b")).toBe(
      "/dev/app.worktrees/feature/y/2-b",
    );
  });

  it("falls back to the open folder without a list or with a bare main entry", () => {
    expect(mainWorktreeFolder([], current)).toBe(current);
    expect(
      mainWorktreeFolder([entry("/dev/app.git", { bare: true }), ...list.slice(1)], current),
    ).toBe(current);
  });
});

describe("hasUncommittedChanges", () => {
  it("counts working tree, index and untracked changes", () => {
    expect(hasUncommittedChanges({ workingTree: 0, index: 0 })).toBe(false);
    expect(hasUncommittedChanges({ workingTree: 1, index: 0 })).toBe(true);
    expect(hasUncommittedChanges({ workingTree: 0, index: 2 })).toBe(true);
    expect(hasUncommittedChanges({ workingTree: 0, index: 0, untracked: 3 })).toBe(true);
    expect(hasUncommittedChanges({ workingTree: 0, index: 0, merge: 1 })).toBe(true);
  });
});

describe("decideCheckout", () => {
  it("ask: checks out when clean and asks when dirty", () => {
    expect(decideCheckout({ mode: "ask", dirty: false })).toBe("here");
    expect(decideCheckout({ mode: "ask", dirty: true })).toBe("ask");
  });

  it("branch and worktree modes never ask", () => {
    expect(decideCheckout({ mode: "branch", dirty: true })).toBe("here");
    expect(decideCheckout({ mode: "worktree", dirty: true })).toBe("worktree");
    expect(decideCheckout({ mode: "worktree", dirty: false })).toBe("worktree");
  });

  it("an explicit choice wins over the mode", () => {
    expect(decideCheckout({ mode: "branch", dirty: true, choice: "worktree" })).toBe("worktree");
    expect(decideCheckout({ mode: "worktree", dirty: false, choice: "here" })).toBe("here");
    expect(decideCheckout({ mode: "ask", dirty: true, choice: "here" })).toBe("here");
  });
});

describe("parseCheckoutMode", () => {
  it("falls back to ask", () => {
    expect(parseCheckoutMode("worktree")).toBe("worktree");
    expect(parseCheckoutMode("branch")).toBe("branch");
    expect(parseCheckoutMode("ask")).toBe("ask");
    expect(parseCheckoutMode("other")).toBe("ask");
    expect(parseCheckoutMode(undefined)).toBe("ask");
  });
});

describe("setup marker", () => {
  it("round-trips", () => {
    const text = serializeSetupMarker({ runSetup: true, createdAt: "2026-01-02T03:04:05.000Z" });
    expect(parseSetupMarker(text)).toEqual({
      runSetup: true,
      createdAt: "2026-01-02T03:04:05.000Z",
    });
  });

  it("is strict about runSetup and tolerant of missing fields", () => {
    expect(parseSetupMarker('{"runSetup":"yes"}')).toEqual({
      runSetup: false,
      createdAt: undefined,
    });
    expect(parseSetupMarker("{}")).toEqual({ runSetup: false, createdAt: undefined });
  });

  it("rejects text that is not a marker", () => {
    expect(parseSetupMarker("")).toBeUndefined();
    expect(parseSetupMarker("not json")).toBeUndefined();
    expect(parseSetupMarker("null")).toBeUndefined();
    expect(parseSetupMarker("42")).toBeUndefined();
  });
});

const entry = (path: string, extra: Partial<Worktree> = {}): Worktree => ({
  path,
  bare: false,
  detached: false,
  prunable: false,
  locked: false,
  ...extra,
});

const MAIN = "/dev/app";
const LIST: [Worktree, Worktree, Worktree, Worktree] = [
  entry(MAIN, { branch: "develop" }),
  entry("/dev/app.worktrees/feature/a/1-x", { branch: "feature/a/1-x" }),
  entry("/dev/app.worktrees/feature/a/2-y", { branch: "feature/a/2-y", locked: true }),
  entry("/dev/app.worktrees/detached", { detached: true, head: "abcdef0123456789" }),
];

describe("removableWorktrees", () => {
  it("excludes the main working tree and the folder of this window", () => {
    const paths = removableWorktrees(LIST, [MAIN, "/dev/app.worktrees/feature/a/1-x"]).map(
      (w) => w.path,
    );
    expect(paths).toEqual(["/dev/app.worktrees/feature/a/2-y", "/dev/app.worktrees/detached"]);
  });

  it("never offers the main tree, even when this window is a worktree", () => {
    const paths = removableWorktrees(LIST, ["/dev/app.worktrees/detached"]).map((w) => w.path);
    expect(paths).not.toContain(MAIN);
    expect(paths).toHaveLength(2);
  });

  it("excludes bare entries", () => {
    const list = [entry("/dev/app.git", { bare: true }), entry("/dev/other", { branch: "x" })];
    expect(removableWorktrees(list, [])).toEqual([list[1]]);
  });
});

describe("removalBlocker", () => {
  it("tells why a worktree is not removed", () => {
    expect(removalBlocker(LIST, LIST[0], [])).toBe("main");
    expect(removalBlocker(LIST, LIST[1], ["/dev/app.worktrees/feature/a/1-x/"])).toBe("current");
    expect(removalBlocker(LIST, LIST[1], [])).toBeUndefined();
  });
});

describe("windowWorktree (Rule WORKTREE-WINDOW-1)", () => {
  it("tells the main folder, counting the other worktrees", () => {
    expect(windowWorktree(LIST, [MAIN])).toEqual({
      kind: "main",
      main: LIST[0],
      current: LIST[0],
      others: 3,
    });
  });

  it("tells a linked worktree, also through a path written differently", () => {
    expect(windowWorktree(LIST, ["/somewhere/else", "/dev/app.worktrees/feature/a/1-x/"])).toEqual({
      kind: "worktree",
      main: LIST[0],
      current: LIST[1],
      others: 2,
    });
  });

  it("does not count the worktrees whose folder is gone", () => {
    const list = [...LIST, entry("/dev/app.worktrees/gone", { branch: "gone", prunable: true })];
    expect(windowWorktree(list, [MAIN])?.others).toBe(3);
  });

  it("is unknown when the folder is not listed or the main entry is bare", () => {
    expect(windowWorktree(LIST, ["/elsewhere"])).toBeUndefined();
    expect(windowWorktree([], [MAIN])).toBeUndefined();
    const bare = [entry("/dev/app.git", { bare: true }), entry("/dev/app", { branch: "develop" })];
    expect(windowWorktree(bare, ["/dev/app"])).toBeUndefined();
  });
});

describe("shortenHome", () => {
  it("writes the home folder as ~", () => {
    expect(shortenHome("/home/me/work/app", "/home/me")).toBe("~/work/app");
    expect(shortenHome("/home/me", "/home/me/")).toBe("~");
    expect(shortenHome("/opt/app", "/home/me")).toBe("/opt/app");
    expect(shortenHome("/home/meme/app", "/home/me")).toBe("/home/meme/app");
    expect(shortenHome("/home/me/app", "")).toBe("/home/me/app");
  });
});

describe("worktreeFolderTree", () => {
  const main = entry("/home/me/work/User_Interface", { branch: "develop" });
  const nested = entry("/home/me/work/User_Interface.worktrees/feature/fui-admin/5641-restart", {
    branch: "x",
  });

  it("shows the main folder alone in the main window", () => {
    expect(worktreeFolderTree(main, main, "/home/me")).toEqual([
      "~/work/",
      "└─ User_Interface  ◀ this window (.git)",
    ]);
  });

  it("shows one folder per line down to the worktree", () => {
    expect(worktreeFolderTree(main, nested, "/home/me")).toEqual([
      "~/work/",
      "├─ User_Interface  main folder (.git)",
      "└─ User_Interface.worktrees/",
      "   └─ feature/",
      "      └─ fui-admin/",
      "         └─ 5641-restart  ◀ this window",
    ]);
  });

  it("keeps full paths outside the home folder", () => {
    expect(worktreeFolderTree(main, main, "/root")).toEqual([
      `${abs("/home/me/work")}/`,
      "└─ User_Interface  ◀ this window (.git)",
    ]);
  });

  it("gives a worktree outside the parent of the main folder its own root", () => {
    expect(worktreeFolderTree(main, entry("/tmp/wt/x", { branch: "x" }), "/home/me")).toEqual([
      `${abs("/tmp/wt")}/`,
      "└─ x  ◀ this window",
      "Main folder: ~/work/User_Interface",
    ]);
  });
});

describe("worktreeStatusBarView", () => {
  it("shows the main folder without highlight", () => {
    const view = worktreeStatusBarView(
      { kind: "main", main: LIST[0], current: LIST[0], others: 1 },
      "",
    );
    expect(view).toMatchObject({
      text: "$(repo) main",
      highlight: false,
      title: "Main folder of app",
    });
    expect(view.tree).toEqual([`${abs("/dev")}/`, "└─ app  ◀ this window (.git)"]);
    expect(view.lines).toContain("1 worktree");
  });

  it("highlights a worktree, with the folder tree", () => {
    const view = worktreeStatusBarView(
      { kind: "worktree", main: LIST[0], current: LIST[1], others: 0 },
      "",
    );
    expect(view).toMatchObject({
      text: "$(list-tree) worktree",
      highlight: true,
      title: "Worktree of app",
    });
    expect(view.tree.at(-1)).toBe("         └─ 1-x  ◀ this window");
    expect(view.lines).toEqual([
      "No other worktrees",
      "Click to open the main folder in a new window",
    ]);
  });
});

describe("worktree texts", () => {
  it("labels with the branch or the short sha", () => {
    expect(worktreeLabel(LIST[1])).toBe("feature/a/1-x");
    expect(worktreeLabel(LIST[3])).toBe("detached at abcdef0");
    expect(worktreeLabel(entry("/x", { detached: true }))).toBe("detached");
  });

  it("describes the path relative to the parent of the repository", () => {
    expect(worktreeDescription(MAIN, LIST[1])).toBe("app.worktrees/feature/a/1-x");
  });

  it("lists what the user should know", () => {
    expect(worktreeDetail(LIST[1], false)).toBe("");
    expect(worktreeDetail(LIST[2], true)).toBe("uncommitted changes, locked");
    expect(worktreeDetail(entry("/x", { prunable: true }), false)).toBe(
      "prunable (folder missing)",
    );
  });
});

describe("worktreesRoot", () => {
  it("is next to the repository", () => {
    expect(worktreesRoot("/dev/app")).toBe(abs("/dev/app.worktrees"));
  });
});

describe("emptyParentCandidates", () => {
  it("lists the folders between the worktree and the root, deepest first", () => {
    expect(
      emptyParentCandidates("/dev/app.worktrees/bugfix/fui-admin/66280-x", "/dev/app.worktrees"),
    ).toEqual([abs("/dev/app.worktrees/bugfix/fui-admin"), abs("/dev/app.worktrees/bugfix")]);
  });

  it("has none for a worktree directly in the root", () => {
    expect(emptyParentCandidates("/dev/app.worktrees/x", "/dev/app.worktrees/")).toEqual([]);
  });

  it("has none when the worktree is outside the root (never walks up to unrelated folders)", () => {
    expect(emptyParentCandidates("/elsewhere/a/b", "/dev/app.worktrees")).toEqual([]);
    expect(emptyParentCandidates("/dev/app.worktrees-other/a/b", "/dev/app.worktrees")).toEqual([]);
  });
});

describe("worktreeOpenAction (Rules WORKTREE-OPEN-1, WORKTREE-OPEN-2)", () => {
  it("opens the worktree that exists and creates it otherwise", () => {
    expect(worktreeOpenAction(true)).toBe("open");
    expect(worktreeOpenAction(false)).toBe("create");
  });
});

describe("Work Item Details panels of a review worktree (Rule REVIEW-AC-1)", () => {
  const NOW = new Date("2026-10-07T12:00:00.000Z");

  it("keeps the work items of the marker", () => {
    const text = serializeSetupMarker({
      runSetup: false,
      createdAt: "2026-10-07T11:59:30.000Z",
      openDetails: [66280, 1.5] as number[],
    });
    const marker = parseSetupMarker(text);
    expect(marker?.openDetails).toEqual([66280]);
    expect(detailsToOpen(marker, NOW)).toEqual([66280]);
  });

  it("ignores an old marker, left by a window that was already open", () => {
    expect(
      detailsToOpen(
        { runSetup: false, createdAt: "2026-10-07T11:50:00.000Z", openDetails: [1] },
        NOW,
      ),
    ).toEqual([]);
    expect(detailsToOpen({ runSetup: true, openDetails: [1] }, NOW)).toEqual([]);
    expect(detailsToOpen(undefined, NOW)).toEqual([]);
  });
});

describe("copy-files globs", () => {
  it("only accepts globs that stay inside the main folder", () => {
    expect(safeGlob(".env.local")).toBe(true);
    expect(safeGlob("apps/*/.env.local")).toBe(true);
    expect(safeGlob("")).toBe(false);
    expect(safeGlob("/etc/passwd")).toBe(false);
    expect(safeGlob("C:/x")).toBe(false);
    expect(safeGlob("../x")).toBe(false);
    expect(safeGlob("a/../../x")).toBe(false);
  });

  it("matches * inside a segment and ** across segments", () => {
    expect(globToRegExp(".env.local").test(".env.local")).toBe(true);
    expect(globToRegExp(".env.local").test("x/.env.local")).toBe(false);
    expect(globToRegExp("apps/*/.env.local").test("apps/web/.env.local")).toBe(true);
    expect(globToRegExp("apps/*/.env.local").test("apps/web/x/.env.local")).toBe(false);
    expect(globToRegExp("**/.env.local").test(".env.local")).toBe(true);
    expect(globToRegExp("**/.env.local").test("a/b/.env.local")).toBe(true);
    expect(globToRegExp(".env.?").test(".env.a")).toBe(true);
    expect(globToRegExp("a+b.txt").test("a+b.txt")).toBe(true);
    expect(globToRegExp("a+b.txt").test("aab.txt")).toBe(false);
  });

  it("starts the search at the literal leading folders", () => {
    expect(globBase(".env.local")).toBe("");
    expect(globBase("apps/*/.env.local")).toBe("apps");
    expect(globBase("config/local/*.json")).toBe("config/local");
    expect(globBase("**/x")).toBe("");
  });

  it("keeps the candidates that match a safe glob", () => {
    const files = [".env.local", "apps/web/.env.local", "apps/web/src/a.ts"];
    expect(matchGlobs([".env.local", "apps/*/.env.local", "../x"], files)).toEqual(
      files.slice(0, 2),
    );
    expect(matchGlobs([], files)).toEqual([]);
  });
});
