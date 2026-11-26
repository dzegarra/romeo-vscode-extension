import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CONTEXT_CARD, DONE, SCRUM_24 } from "../../../design/data.ts";
import {
  Avatar,
  ClosedRow,
  SearchBox,
  StatusSection,
  TaskRow,
  ViewState,
  WorkItemCard,
} from "./index.ts";

const html = (el: React.ReactElement) => renderToStaticMarkup(el);

describe("WorkItemCard", () => {
  it("is a tree item named like a sentence, with its tasks unfolded", () => {
    const out = html(<WorkItemCard {...SCRUM_24} />);
    expect(out).toContain('role="treeitem"');
    expect(out).toContain('aria-level="3"');
    expect(out).toContain(
      'aria-label="Product Backlog Item 24, [scrum] Pay with a saved card, Committed"',
    );
    expect(out).toContain('aria-expanded="true"');
    expect(out.match(/role="treeitem"/g)).toHaveLength(4);
  });

  it("folds its tasks when every task is done (004 story 3)", () => {
    const out = html(
      <WorkItemCard {...SCRUM_24} tasks={SCRUM_24.tasks!.map((t) => ({ ...t, state: DONE }))} />,
    );
    expect(out).toContain('aria-expanded="false"');
    expect(out).toContain('title="3 of 3 tasks done"');
    expect(out.match(/role="treeitem"/g)).toHaveLength(1);
  });

  it("describes a change since the last look (004/FR-017)", () => {
    expect(html(<WorkItemCard {...SCRUM_24} changed />)).toContain(
      'aria-description="Changed since you last looked."',
    );
    expect(html(<WorkItemCard {...SCRUM_24} />)).not.toContain("aria-description");
  });

  it("keeps the quick actions out of the tab order and away from screen readers (004/FR-020)", () => {
    const out = html(<WorkItemCard {...SCRUM_24} />);
    expect(out).toMatch(
      /aria-hidden="true"><button[^>]*aria-label="Open in browser"[^>]*tabindex="-1"/,
    );
  });

  it("draws the id as a link and the Open icon only with onOpenDetails (012)", () => {
    const off = html(<WorkItemCard {...SCRUM_24} />);
    expect(off).not.toContain("data-id-link");
    expect(off).not.toContain('aria-label="Open details"');
    const on = html(<WorkItemCard {...SCRUM_24} onOpenDetails={() => undefined} />);
    expect(on).toMatch(/<button[^>]*data-id-link=""[^>]*tabindex="-1"[^>]*>#24<\/button>/);
    expect(on).toMatch(/aria-hidden="true"><button[^>]*aria-label="Open details"/);
  });

  it("shows effort, two tags and +N", () => {
    const out = html(<WorkItemCard {...SCRUM_24} tags={["a", "b", "c", "d"]} />);
    expect(out).toContain('aria-label="Effort 8"');
    expect(out).toContain(">+2<");
  });

  it("shows the assignee only when it is not you", () => {
    expect(html(<WorkItemCard {...CONTEXT_CARD} />)).toContain('aria-label="Assigned to User 2"');
    expect(html(<WorkItemCard {...SCRUM_24} assignee="You" />)).not.toContain("Assigned to you");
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

  it("StatusSection names the category, not a process state (004/FR-016)", () => {
    const out = html(<StatusSection category="Proposed" count={3} />);
    expect(out).toContain('aria-label="Not started, 3"');
    expect(out).toContain('aria-level="2"');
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

  it("ViewState errors are alerts, loading is busy", () => {
    expect(html(<ViewState kind="offline" title="You're offline" />)).toContain('role="alert"');
    expect(html(<ViewState kind="signIn" title="Sign in" />)).not.toContain('role="alert"');
    expect(html(<ViewState kind="loading" />)).toContain('aria-busy="true"');
  });
});

describe("SearchBox (010 story 4)", () => {
  it("shows its first hint while empty, hidden from screen readers; the field keeps its name", () => {
    const out = renderToStaticMarkup(
      <SearchBox value="" placeholders={["#36", "Pay with a saved card"]} />,
    );
    expect(out).toMatch(/aria-hidden="true"><span[^>]*>#36</);
    expect(out).not.toContain("Pay with a saved card");
    expect(out).toContain('aria-label="Search work items by id, title or branch"');
  });

  it("no examples: no hint at all", () => {
    expect(renderToStaticMarkup(<SearchBox value="" />)).not.toMatch(/bu-SearchBox__hint/);
  });

  it("shows no hint once something is typed, and offers to clear it", () => {
    const out = renderToStaticMarkup(<SearchBox value="41" placeholders={["#36"]} />);
    expect(out).not.toContain("#36");
    expect(out).toContain('aria-label="Clear the search"');
  });
});
