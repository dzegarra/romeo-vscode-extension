import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AvatarProvider, createAvatarStore } from "../avatars.tsx";
import { CONTEXT_CARD, SCRUM_24, T } from "../../../design/data.ts";
import { cardProps } from "./WorkItemCard/storyCards.ts";
import {
  ActionBar,
  Button,
  Avatar,
  RefBadge,
  BeforeCompletion,
  BranchList,
  DependencyList,
  ClosedRow,
  SearchField,
  TaskRow,
  ViewState,
  WorkItemCard,
  RefreshButton,
  SprintChip,
  BoardCorner,
} from "./index.ts";

const PNG = "data:image/png;base64,AAAA";
const html = (el: React.ReactElement) => renderToStaticMarkup(el);

// The webview only renders in a browser; this server render is a test shortcut, so React's warning
// that layout effects do nothing on the server is expected here.
const realError = console.error.bind(console);
let quiet: { mockRestore(): void } | undefined;
beforeAll(() => {
  quiet = vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    if (
      typeof args[0] === "string" &&
      args[0].includes("useLayoutEffect does nothing on the server")
    )
      return;
    realError(...args);
  });
});
afterAll(() => quiet?.mockRestore());

describe("WorkItemCard", () => {
  const props = (card: typeof SCRUM_24, patch = {}) => cardProps(card, patch);

  it("is a tree item named like a sentence", () => {
    const out = html(<WorkItemCard {...props(SCRUM_24)} />);
    expect(out).toContain('role="treeitem"');
    expect(out).toContain('aria-level="3"');
    expect(out).toContain(
      'aria-label="Product Backlog Item 24, [scrum] Pay with a saved card, Committed"',
    );
    expect(out).toContain('data-id="24"');
  });

  it("draws the id as a link only with onOpenDetails (012)", () => {
    const id = /<button[^>]*aria-label="Product Backlog Item 24[^"]*"/;
    const off = html(<WorkItemCard {...props(SCRUM_24)} />);
    expect(off).not.toMatch(id);
    const on = html(<WorkItemCard {...props(SCRUM_24)} onOpenDetails={() => undefined} />);
    expect(on).toMatch(id);
  });

  it("has no quick actions: Enter and the context menu do the same (canvas v208)", () => {
    const out = html(<WorkItemCard {...props(SCRUM_24)} onOpen={() => undefined} />);
    expect(out).not.toContain('aria-label="Open in browser"');
    expect(out).not.toContain('aria-label="Copy link"');
    expect(out).not.toContain('aria-label="Open details"');
  });

  it("describes a change since the last look (004/FR-017)", () => {
    expect(html(<WorkItemCard {...props(SCRUM_24)} changed />)).toContain(
      'aria-description="Changed since you last looked. Right arrow: hover card of the ID."',
    );
    expect(html(<WorkItemCard {...props(SCRUM_24)} />)).not.toContain("Changed since");
  });

  it("the state pill is a button on your item and a label on another person's", () => {
    const mine = html(<WorkItemCard {...props(SCRUM_24)} onChangeState={() => undefined} />);
    // The kit button wraps its text in a face span, so the name is inside the button, not its direct child.
    expect(mine).toMatch(/<button[^>]*title="Change state"[^>]*>(<span[^>]*>)*Committed<\/span>/);
    const other = html(
      <WorkItemCard {...props(SCRUM_24, { readOnly: true })} onChangeState={() => undefined} />,
    );
    expect(other).not.toContain("Change state");
  });

  it("shows two tags, the assignee, and no avatar glyph of someone else for yours", () => {
    const out = html(<WorkItemCard {...props(SCRUM_24)} />);
    expect(out).toContain(">payments<");
    expect(out).toContain('aria-label="Assigned to you"');
    expect(
      html(<WorkItemCard {...props(CONTEXT_CARD, { assignee: { name: "User 2" } })} />),
    ).toContain('aria-label="Assigned to User 2"');
    expect(html(<WorkItemCard {...props(SCRUM_24, { assignee: undefined })} />)).toContain(
      'aria-label="Unassigned"',
    );
  });

  it("says 'no tasks yet' without tasks and counts them with some", () => {
    expect(html(<WorkItemCard {...props(SCRUM_24, { tasks: undefined })} />)).toContain(
      "no tasks yet",
    );
    expect(html(<WorkItemCard {...props(SCRUM_24)} />)).toContain("1 of 3 tasks done");
  });
});

describe("rows and sections", () => {
  it("TaskRow has no avatar for your own task", () => {
    const t = SCRUM_24.tasks![0]!;
    expect(html(<TaskRow {...t} assignee="You" />)).not.toContain(
      'role="img" aria-label="Assigned',
    );
    expect(html(<TaskRow {...t} assignee={undefined} />)).toContain('aria-label="Unassigned"');
  });

  it("ClosedRow counts and folds", () => {
    expect(html(<ClosedRow count={2} />)).toContain('aria-label="2 closed items"');
    expect(html(<ClosedRow count={2} />)).toContain('aria-expanded="false"');
  });
});

describe("primitives and states", () => {
  it("Avatar names the person", () => {
    expect(html(<Avatar name="You" />)).toContain('aria-label="Assigned to you"');
    expect(html(<Avatar />)).toContain('aria-label="Unassigned"');
  });

  it("Avatar draws initials with no photo, no provider or an unassigned person", () => {
    expect(html(<Avatar name="User 2" person="k2" />)).not.toContain("<img");
    const store = createAvatarStore(() => undefined);
    store.receive({ type: "avatars", full: true, photos: { k2: PNG } });
    const out = renderToStaticMarkup(
      <AvatarProvider store={store}>
        <Avatar name="User 3" person="other" />
        <Avatar />
      </AvatarProvider>,
    );
    expect(out).not.toContain("<img");
  });

  it("ViewState errors are alerts, loading is busy", () => {
    expect(html(<ViewState kind="offline" title="You're offline" />)).toContain('role="alert"');
    expect(html(<ViewState kind="signIn" title="Sign in" />)).not.toContain('role="alert"');
    expect(html(<ViewState kind="loading" />)).toContain('aria-busy="true"');
  });
});

describe("SearchField", () => {
  it("shows its first hint while empty, hidden from screen readers; the field keeps its name", () => {
    const out = renderToStaticMarkup(
      <SearchField
        label="Search work items"
        value=""
        placeholder={["#36", "Pay with a saved card"]}
      />,
    );
    expect(out).toMatch(/aria-hidden="true"><span[^>]*>#36</);
    expect(out).not.toContain("Pay with a saved card");
    expect(out).toContain('aria-label="Search work items"');
  });

  it("no examples: no hint at all", () => {
    expect(
      renderToStaticMarkup(<SearchField label="Search" value="" placeholder={[]} />),
    ).not.toMatch(/bu-SearchField__example/);
  });

  it("shows no hint once something is typed, and offers to clear it", () => {
    const out = renderToStaticMarkup(
      <SearchField label="Search" value="41" placeholder={["#36"]} />,
    );
    expect(out).not.toContain("#36");
    expect(out).toContain('aria-label="Clear the search (Esc)"');
  });
});

describe("ActionBar (012)", () => {
  const more = ["reload", "openWeb"] as ("reload" | "openWeb")[];
  it("highlights the primary step and keeps the rest in the menu", () => {
    const out = html(
      <ActionBar
        actions={{ primary: { action: "openPullRequest", prId: 57 }, more }}
        defaultOpen="more"
      />,
    );
    expect(out).toContain("Open PR !57");
    // The menu's rows render in a portal once open: ActionBar.browser.test.tsx checks them.
    expect(out).toContain('aria-haspopup="menu"');
  });
  it("makes Checkout the highlighted step when marked, with its menu", () => {
    const out = html(
      <ActionBar
        actions={{
          checkout: { branch: "b", menu: ["deleteBranch"], primary: true },
          more,
        }}
        defaultOpen="checkout"
      />,
    );
    expect(out).toContain("Checkout");
    expect(out).toContain('aria-haspopup="menu"');
  });
  it("says what the running step does", () => {
    const out = html(
      <ActionBar actions={{ primary: { action: "createBranch" }, more }} running="createBranch" />,
    );
    expect(out).toContain("Creating branch…");
    expect(out).toContain('aria-busy="true"');
  });
});

describe("BranchList (012)", () => {
  it("shows checked out, ahead and behind", () => {
    const out = html(
      <BranchList
        branches={[
          {
            name: "feature/x",
            repository: "r",
            checkedOut: true,
            ahead: 3,
            behind: 0,
          },
        ]}
      />,
    );
    expect(out).toContain("checked out");
    expect(out).toContain("3 ahead, 0 behind");
  });
  it("shows the name only for a branch that is not tracked", () => {
    const out = html(<BranchList branches={[{ name: "feature/y" }]} />);
    expect(out).toContain("feature/y");
    expect(out).not.toContain("ahead");
  });
  it("renders nothing when empty", () => {
    expect(html(<BranchList branches={[]} />)).toBe("");
  });
});

describe("BeforeCompletion (012)", () => {
  it("says nothing is in the way when empty", () => {
    expect(html(<BeforeCompletion items={[]} />)).toContain("Nothing in the way");
  });
  it("lists predecessors, required and listed fields and tags", () => {
    const out = html(
      <BeforeCompletion
        items={[
          { kind: "predecessor", id: 28, title: "Store", assignee: "User 2" },
          { kind: "predecessor", id: 29, title: "Other" },
          { kind: "requiredField", name: "Acceptance Criteria" },
          { kind: "listedField", name: "Due Date" },
          { kind: "listedTag", name: "reviewed" },
        ]}
      />,
    );
    expect(out).toContain("open predecessor, User 2");
    expect(out).toContain("Acceptance Criteria is empty");
    expect(out).toContain("Due Date is empty");
    expect(out).toContain("Tag reviewed is missing");
  });
});

describe("DependencyList (012)", () => {
  it("shows the sprint, 'no sprint' and the risk mark", () => {
    const out = html(
      <DependencyList
        predecessors={[{ id: 28, title: "A", state: "New", sprint: "Sprint 4", risk: true }]}
        successors={[{ id: 31, title: "B", state: "New", risk: false }]}
      />,
    );
    expect(out).toContain("New, Sprint 4");
    expect(out).toContain("New, no sprint");
    expect(out).toContain("risk");
    expect(out).toContain("Successors");
  });
  it("says none when empty", () => {
    expect(html(<DependencyList predecessors={[]} successors={[]} />)).toContain(
      "No predecessors or successors.",
    );
  });
});

describe("RefBadge", () => {
  it("names type, id, title and state in the tooltip, and why a PR needs the user", () => {
    const item = html(
      <RefBadge
        kind="item"
        id={7}
        type={T.Pbi}
        category="InProgress"
        stateName="Committed"
        title="Login"
      />,
    );
    expect(item).toContain("Product Backlog Item 7 · Login · Committed");
    const pr = html(<RefBadge kind="pr" id={9} state="active" needsYou="CI failed" title="Fix" />);
    expect(pr).toContain("Pull request 9 · Fix · Published · CI failed");
    expect(html(<RefBadge kind="item" id={7} type={T.Pbi} />)).not.toContain(">#7");
  });
  it("is a button only with a click handler", () => {
    expect(html(<RefBadge kind="pr" id={1} state="draft" />)).not.toContain("<button");
    expect(html(<RefBadge kind="pr" id={1} state="draft" onClick={() => {}} />)).toContain(
      "<button",
    );
  });
});

describe("Button busy (014 Refresh)", () => {
  it("renames itself and is aria-disabled, but not disabled", () => {
    const out = html(
      <Button variant="icon" compact icon="refresh" label="Refresh" busy busyLabel="Refreshing…" />,
    );
    expect(out).toContain('aria-label="Refreshing…"');
    expect(out).toContain('title="Refreshing…"');
    // aria-disabled while busy is set in an effect: Button.browser.test.tsx checks it in a real page.
    expect(out).not.toMatch(/ disabled=""/);
    expect(html(<Button variant="icon" compact icon="refresh" label="Refresh" />)).not.toContain(
      "aria-disabled",
    );
  });
});

describe("RefreshButton", () => {
  it("is the icon Button: idle name, busy name, aria-disabled and not disabled", () => {
    const idle = html(<RefreshButton />);
    expect(idle).toContain('aria-label="Refresh"');
    expect(idle).not.toContain("aria-disabled");
    const out = html(<RefreshButton busy />);
    expect(out).toContain('aria-label="Refreshing…"');
    // aria-disabled while busy is set in an effect: Button.browser.test.tsx checks it in a real page.
    expect(out).not.toMatch(/ disabled=""/);
  });
});

describe("SprintChip (014)", () => {
  it("draws the short text with a two-line tooltip and a one-line name", () => {
    const out = html(
      <SprintChip name="Sprint 12" start="2026-11-23" finish="2026-12-04" status="current" />,
    );
    expect(out).toContain(">S12<");
    expect(out).toContain('title="Sprint 12\n23 Nov – 4 Dec 2026 · current"');
    expect(out).toContain('aria-label="Sprint 12, 23 Nov – 4 Dec 2026 · current"');
    expect(out).not.toContain("tabindex");
  });
  it("says when it has no dates or has not started", () => {
    expect(html(<SprintChip name="Hardening" status="nodates" />)).toContain(
      'aria-label="Hardening, no dates"',
    );
    expect(
      html(<SprintChip name="Sprint 13" start="2026-12-07" finish="2026-12-18" status="future" />),
    ).toContain("not started");
  });
});

describe("BoardCorner (014)", () => {
  const base = { canFold: true, canUnfold: true, canToday: true };
  it("is a toolbar of three buttons with their names", () => {
    const out = html(<BoardCorner {...base} />);
    expect(out).toContain('role="toolbar"');
    expect(out).toContain('aria-label="Rows and today"');
    expect(out).toContain('aria-label="Fold one level"');
    expect(out).toContain('aria-label="Unfold one level"');
    expect(out).toContain('title="Scroll to today"');
    expect(out).not.toMatch(/ disabled=""/);
  });
  it("disables what would change nothing, and everything while loading", () => {
    expect(html(<BoardCorner {...base} canToday={false} />)).toContain(
      'title="Today is outside the dates shown"',
    );
    expect(html(<BoardCorner {...base} canFold={false} />).match(/ disabled=""/g)).toHaveLength(1);
    expect(html(<BoardCorner {...base} loading />).match(/ disabled=""/g)).toHaveLength(3);
  });
});
