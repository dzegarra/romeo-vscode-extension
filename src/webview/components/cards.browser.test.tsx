import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import { COMMITTED, DONE, S, SCRUM_PRS, T } from "../../../design/data.ts";
import type { CardShell } from "../../core/cards/models.ts";
import { MetaBadge } from "./MetaBadge/MetaBadge.tsx";
import { designCardOf, designPropsOf } from "../myWork/prCardDesign.ts";
import { MiniTrack } from "./MiniTrack/MiniTrack.tsx";
import { PullRequestCard } from "./PullRequestCard/PullRequestCard.tsx";
import { RefBadge } from "./RefBadge/RefBadge.tsx";
import { StateButton } from "./StateButton/StateButton.tsx";
import { TeamBadge } from "./TeamBadge/TeamBadge.tsx";
import { TaskRow } from "./TaskRow/TaskRow.tsx";
import { WorkItemCard } from "./WorkItemCard/WorkItemCard.tsx";
import { cardProps, NORMAL } from "./WorkItemCard/storyCards.ts";
import { WorkCard } from "./WorkCard/WorkCard.tsx";
import { CI_FAILED_MINE } from "./TrackBars/storyTracks.ts";

// 018 T011-T015: the pieces of the ported cards, in a real browser (sizes and states need CSS).
// The theme variables the tokens read (no VS Code here): a dark theme.
const THEME: Record<string, string> = {
  "--vscode-editor-background": "#1f1f1f",
  "--vscode-sideBar-background": "#252526",
  "--vscode-foreground": "#cccccc",
  "--vscode-editorWarning-foreground": "#cca700",
  "--vscode-errorForeground": "#f85149",
  "--vscode-charts-green": "#388a34",
  "--vscode-textLink-foreground": "#3794ff",
  "--vscode-focusBorder": "#007fd4",
  "--vscode-descriptionForeground": "#9d9d9d",
};
for (const [name, value] of Object.entries(THEME))
  document.documentElement.style.setProperty(name, value);

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});
async function draw(el: React.ReactElement) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(el));
  return host;
}
const shell = (o: Partial<CardShell> = {}): CardShell => ({ key: "24", tone: "neutral", ...o });

describe("WorkCard", () => {
  it("is 48 px high when compact, whatever its content", async () => {
    const h = await draw(
      <div style={{ width: 300 }}>
        <WorkCard card={shell()} label="a" density="compact">
          <span>One line</span>
          <span>Two lines</span>
          <span>Three lines</span>
        </WorkCard>
        <WorkCard card={shell()} label="b" density="compact">
          <span>Short</span>
        </WorkCard>
      </div>,
    );
    const cards = [...h.querySelectorAll("article")];
    expect(cards.map((c) => c.getBoundingClientRect().height)).toEqual([48, 48]);
  });

  it("names the card, carries its data, and is a tree item inside a tree", async () => {
    const h = await draw(
      <>
        <WorkCard card={shell({ workItem: 24 })} label="Pay with a saved card" />
        <WorkCard card={shell()} label="b" as="li" />
      </>,
    );
    const card = h.querySelector("article")!;
    expect(card.getAttribute("aria-label")).toBe("Pay with a saved card");
    expect(card.getAttribute("data-wi")).toBe("24");
    expect(card.getAttribute("role")).toBe("listitem");
    expect(h.querySelector("li")!.getAttribute("role")).toBe("treeitem");
  });

  it("marks the current card, the highlight, and a loading card", async () => {
    const h = await draw(
      <>
        <WorkCard card={shell({ current: true })} label="a" highlighted />
        <WorkCard card={shell()} label="b" skeleton={4} />
      </>,
    );
    const [current, loading] = [...h.querySelectorAll("article")];
    expect(current!.getAttribute("aria-current")).toBe("true");
    expect(current!.classList.contains("is-hl")).toBe(true);
    expect(loading!.getAttribute("aria-busy")).toBe("true");
    expect(loading!.querySelectorAll("i")).toHaveLength(4);
  });

  it("shows the amber double frame, the dashed removed frame the completed pull request frame and the faded done work item", async () => {
    const h = await draw(
      <>
        <WorkCard card={shell({ current: true, tone: "amber" })} label="a" />
        <WorkCard card={shell({ dashed: true })} label="b" />
        <WorkCard card={shell({ faded: true, tone: "green" })} label="c" />
        <WorkCard card={shell({ completed: true })} label="d" />
      </>,
    );
    const [current, removed, done, completed] = [...h.querySelectorAll("article")].map((c) =>
      getComputedStyle(c),
    );
    expect(current!.borderTopWidth).toBe("2px");
    expect(removed!.borderTopStyle).toBe("dashed");
    expect(Number(done!.opacity)).toBeLessThan(1);
    // A completed pull request: a 2 px success frame, at full strength (020 FR-015).
    expect(completed!.borderTopWidth).toBe("2px");
    expect(Number(completed!.opacity)).toBe(1);
    expect(completed!.borderTopColor).toBe(done!.borderTopColor);
  });

  it("swaps its face on a density switch and keeps one set of controls", async () => {
    const el = (density: "normal" | "compact") => (
      <WorkCard card={shell()} label="x" density={density}>
        <button type="button">{density}</button>
      </WorkCard>
    );
    const h = await draw(el("normal"));
    await act(async () => root!.render(el("compact")));
    await vi.waitFor(() => expect(h.querySelectorAll("button")).toHaveLength(1));
    expect(h.querySelector("button")!.textContent).toBe("compact");
  });
});

describe("StateButton", () => {
  const border = (el: Element) => getComputedStyle(el).borderTopColor;
  const background = (el: Element) => getComputedStyle(el).backgroundColor;
  const clear = "rgba(0, 0, 0, 0)";
  const settled = (el: Element) => Promise.all(el.getAnimations().map((a) => a.finished));

  it("is a button on your items: a border only on hover, a background only while pressed", async () => {
    const onChangeState = vi.fn();
    const h = await draw(<StateButton state={COMMITTED} onChangeState={onChangeState} />);
    const button = h.querySelector("button")!;
    // An earlier test may have left the pointer where the button is drawn.
    await userEvent.unhover(button);
    await settled(button);
    expect(border(button)).toBe(clear);
    expect(background(button)).toBe(clear);
    await userEvent.hover(button);
    await settled(button);
    expect(border(button)).not.toBe(clear);
    expect(background(button)).toBe(clear);
    await userEvent.click(button);
    expect(onChangeState).toHaveBeenCalledOnce();
  });

  it("gets a border on keyboard focus", async () => {
    const h = await draw(<StateButton state={COMMITTED} onChangeState={() => undefined} />);
    await userEvent.tab();
    expect(document.activeElement).toBe(h.querySelector("button"));
    expect(border(h.querySelector("button")!)).not.toBe(clear);
  });

  it("is a label on somebody else's item: no button, never a border or a background", async () => {
    const h = await draw(
      <StateButton state={COMMITTED} readOnly hovered pressed onChangeState={() => undefined} />,
    );
    expect(h.querySelector("button")).toBeNull();
    const label = h.querySelector("span")!;
    expect(label.textContent).toBe("Committed");
    await userEvent.hover(label);
    expect(border(label)).toBe(clear);
    expect(background(label)).toBe(clear);
  });

  it("does not let the click reach the card around it", async () => {
    const onCard = vi.fn();
    const h = await draw(
      <div onClick={onCard}>
        <StateButton state={DONE} onChangeState={() => undefined} />
      </div>,
    );
    await userEvent.click(h.querySelector("button")!);
    expect(onCard).not.toHaveBeenCalled();
  });

  it("draws a state the process no longer has with a dashed border and says why", async () => {
    const h = await draw(<StateButton state={S("Retired", "Unknown")} readOnly />);
    const label = h.querySelector("span")!;
    expect(getComputedStyle(label).borderTopStyle).toBe("dashed");
    expect(label.getAttribute("title")).toContain("no longer in the process");
  });
});

describe("RefBadge PR glyph (020 FR-016)", () => {
  it("draws git-pr for every PR state but draft and abandoned", async () => {
    const h = await draw(
      <div>
        <RefBadge kind="pr" id={1} state="active" />
        <RefBadge kind="pr" id={2} state="merged" />
        <RefBadge kind="pr" id={3} state="draft" />
        <RefBadge kind="pr" id={4} state="abandoned" />
        {(["draft", "inReview", "ciFailed", "ready", "completed"] as const).map((chip) => (
          <RefBadge key={chip} kind="prChip" id={5} chip={chip} />
        ))}
      </div>,
    );
    const glyph = (el: Element) => el.querySelector("svg")!.innerHTML;
    const [active, merged, draft, abandoned, ...chips] = [...h.querySelector("div")!.children].map(
      glyph,
    );
    expect(merged).toBe(active);
    expect(draft).not.toBe(active);
    expect(abandoned).not.toBe(active);
    expect(abandoned).not.toBe(draft);
    expect(chips[0]).toBe(draft);
    for (const c of chips.slice(1)) expect(c).toBe(active);
  });
});

describe("TeamBadge and MetaBadge", () => {
  it("are exactly as high as a RefBadge, in both sizes", async () => {
    for (const size of ["md", "sm"] as const) {
      const h = await draw(
        <div style={{ display: "flex" }}>
          <RefBadge kind="item" id={1042} type={T.Pbi} size={size} />
          <TeamBadge name="Checkout" size={size} />
          <MetaBadge tag="checkout" size={size} />
          <MetaBadge priority={1} size={size} />
        </div>,
      );
      const heights = [...h.querySelector("div")!.children].map(
        (c) => c.getBoundingClientRect().height,
      );
      expect(heights, size).toEqual(Array(4).fill(size === "md" ? 20 : 16));
      await act(async () => root?.unmount());
      h.remove();
    }
  });

  it("names the team in full on hover and for a screen reader", async () => {
    const h = await draw(<TeamBadge name="Payments" />);
    const badge = h.querySelector("[role=img]")!;
    expect(badge.textContent).toBe("PAY");
    expect(badge.getAttribute("aria-label")).toBe("Team: Payments");
    await userEvent.hover(badge);
    await vi.waitFor(() =>
      expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Team: Payments"),
    );
  });

  it("colours priority 1 red, 2 amber and the others grey", async () => {
    const h = await draw(
      <>
        <MetaBadge priority={1} />
        <MetaBadge priority={2} />
        <MetaBadge priority={3} />
        <MetaBadge priority={4} />
        <MetaBadge tag="checkout" />
      </>,
    );
    const colours = [...h.querySelectorAll("span")].map((c) => getComputedStyle(c).backgroundColor);
    expect(new Set(colours.slice(2)).size).toBe(1);
    expect(colours[0]).not.toBe(colours[1]);
    expect(colours[0]).not.toBe(colours[2]);
    expect(colours[1]).not.toBe(colours[2]);
    expect([...h.querySelectorAll("span")].map((c) => c.textContent)).toEqual([
      "P1",
      "P2",
      "P3",
      "P4",
      "checkout",
    ]);
  });
});

describe("MiniTrack", () => {
  it("draws six segments, each state in its own colour, and tells the stations in its tooltip", async () => {
    const h = await draw(<MiniTrack stations={CI_FAILED_MINE} />);
    const mini = h.querySelector("[role=img]")!;
    expect(mini.children).toHaveLength(6);
    const [passed, , yourMove, notReached] = [...mini.children].map(
      (c) => getComputedStyle(c).backgroundColor,
    );
    expect(new Set([passed, yourMove, notReached]).size).toBe(3);
    expect(mini.getAttribute("title")).toContain("CI: your move, failed on PR 57");
  });
});

describe("PullRequestCard (018 US4)", () => {
  const [required] = SCRUM_PRS.reviews;
  const mine = SCRUM_PRS.mine[0]!;
  const rowOf = (h: HTMLElement) => [...h.querySelectorAll<HTMLElement>("[data-reviewer]")];
  const box = (el: Element) => {
    const r = el.getBoundingClientRect();
    return [r.x, r.y, r.width, r.height];
  };
  const drawCard = (more: Parameters<typeof designCardOf>[1], pr = required!) =>
    draw(
      <ul style={{ width: 300, listStyle: "none", padding: 0 }}>
        <PullRequestCard {...designPropsOf(pr, more)} />
      </ul>,
    );

  it("draws a ring per reviewer: required first and solid, optional dashed, the colour is the vote", async () => {
    const h = await drawCard({
      reviewers: [
        {
          name: "User 2",
          vote: "approved",
          required: true,
          you: false,
          tip: "User 2 approved · required",
        },
        {
          name: "User 3",
          vote: "wait",
          required: false,
          you: false,
          tip: "User 3 waits for the author · optional",
        },
      ],
    });
    const [a, b] = rowOf(h) as [HTMLElement, HTMLElement];
    expect(rowOf(h)).toHaveLength(2);
    expect(getComputedStyle(a).outlineStyle).toBe("solid");
    expect(getComputedStyle(b).outlineStyle).toBe("dashed");
    expect(getComputedStyle(a).outlineColor).not.toBe(getComputedStyle(b).outlineColor);
    expect(getComputedStyle(a).outlineWidth).toBe("2px");
  });

  it("thickens a ring on hover and on focus without moving it or its siblings; the tooltip says vote and role", async () => {
    const h = await drawCard({});
    const rings = rowOf(h);
    expect(rings.length).toBeGreaterThan(1);
    const before = [...rings.map(box), box(h.querySelector("[data-card-head]")!)];
    await userEvent.hover(rings[0]!);
    await vi.waitFor(() => expect(getComputedStyle(rings[0]!).outlineWidth).toBe("3px"));
    expect(getComputedStyle(rings[1]!).outlineWidth).toBe("2px");
    expect([...rings.map(box), box(h.querySelector("[data-card-head]")!)]).toEqual(before);
    expect(rings[0]!.getAttribute("aria-label")).toMatch(/ · (required|optional)$/);
    await userEvent.hover(h.querySelector("[data-card-head]")!);
    await vi.waitFor(() => expect(getComputedStyle(rings[0]!).outlineWidth).toBe("2px"));
    await act(async () => rings[1]!.focus());
    await vi.waitFor(() => expect(getComputedStyle(rings[1]!).outlineWidth).toBe("3px"));
    expect([...rings.map(box), box(h.querySelector("[data-card-head]")!)]).toEqual(before);
  });

  it("says 'You have not voted' for the user and the vote then the role in the tip", async () => {
    const h = await drawCard({});
    const tips = rowOf(h).map((r) => r.getAttribute("aria-label"));
    expect(tips).toContain("You have not voted · required");
    expect(tips).toContain("User 3 approved · optional");
  });

  it("says '3 open comments' for three unresolved threads, and nothing without them", async () => {
    const h = await drawCard({ unresolvedComments: 3 });
    expect(h.textContent).toContain("3 open comments");
    await act(async () => root!.unmount());
    host?.remove();
    const none = await drawCard({});
    expect(none.textContent).not.toContain("comment");
  });

  it("a required approval and an optional wait: two rings, the first solid and approved, the second dashed", async () => {
    const h = await drawCard(
      {
        reviewers: [
          {
            name: "User 2",
            vote: "approved",
            required: true,
            you: false,
            tip: "User 2 approved · required",
          },
          {
            name: "User 3",
            vote: "wait",
            required: false,
            you: false,
            tip: "User 3 waits for the author · optional",
          },
        ],
      },
      mine,
    );
    const rings = rowOf(h);
    expect(rings.map((r) => [r.dataset["vote"], getComputedStyle(r).outlineStyle])).toEqual([
      ["approved", "solid"],
      ["wait", "dashed"],
    ]);
  });

  it("draws less when the work item is not on the page: no work item badge", async () => {
    const h = await drawCard({});
    expect(
      h.querySelectorAll("[data-card-head] [role='img'], [data-card-head] button").length,
    ).toBeGreaterThan(0);
    expect(h.textContent).not.toContain("Team");
  });
});

describe("PullRequestCard facts (021 US2)", () => {
  const [required] = SCRUM_PRS.reviews;
  const waiting = SCRUM_PRS.mine[3]!;
  const wrap = (el: React.ReactElement) => (
    <ul style={{ width: 300, listStyle: "none", padding: 0 }}>{el}</ul>
  );
  const facts = {
    repo: "billing-service",
    tests: { passed: 12, failed: 2, total: 14 },
    coverage: { pct: 82.4, level: "good" as const },
    size: { files: 12, capped: false },
  };

  it("scenario 1: compact draws only the chip, title, repository icon, time left, strip, tests and icons, in 48 px", async () => {
    const h = await draw(
      wrap(
        <PullRequestCard
          {...designPropsOf(required!, { ...facts, unresolvedComments: 2 })}
          clock={{
            pct: 100,
            tone: "overdue",
            at: "overdue since Mon 10:00",
            short: "overdue by 3 h",
          }}
          density="compact"
        />,
      ),
    );
    const card = h.querySelector("li")!;
    expect(card.getBoundingClientRect().height).toBe(48);
    expect(h.querySelector("[data-repo-icon]")).not.toBeNull();
    const when = h.querySelector("[data-clock-time]")!;
    expect(when.textContent).toBe("overdue by 3 h");
    expect(when.getAttribute("title")).toBe("overdue since Mon 10:00");
    expect(h.querySelector("[data-tests]")!.textContent).toBe("12");
    expect(h.querySelector("[data-signal=info]")).not.toBeNull();
    expect(h.querySelector("[data-station]")).not.toBeNull();
    // Nothing else: no status text, no repository name, no foot, no coverage.
    expect(h.textContent).not.toContain("billing-service");
    expect(h.textContent).not.toContain("82%");
    expect(h.querySelector("[data-foot]")).toBeNull();
    expect(h.querySelector("[data-clock]")).toBeNull();
  });

  it("scenario 1: normal draws repository, size, tests, coverage and the age tooltip", async () => {
    const openedAt = new Date(Date.now() - (3 * 24 + 4.5) * 3_600_000).toISOString();
    const h = await draw(
      wrap(<PullRequestCard {...designPropsOf(waiting, { ...facts, openedAt })} />),
    );
    expect(h.querySelector("[data-card-head]")!.textContent).toContain("billing-service");
    expect(h.querySelector("[data-size='']")!.textContent).toBe("12 files");
    expect(h.querySelector("[data-tests]")!.textContent).toBe("12");
    expect(h.querySelector("[data-foot]")!.textContent).toContain("82%");
    expect(h.querySelector("[data-age]")!.getAttribute("title")).toBe("Open for 3 days 4 hours");
  });

  it("draws the clock time in the head's first row, coloured by the clock", async () => {
    const h = await draw(
      wrap(
        <PullRequestCard
          {...designPropsOf(required!)}
          clock={{ pct: 85, tone: "soon", at: "due tomorrow 14:30" }}
        />,
      ),
    );
    const time = h.querySelector<HTMLElement>("[data-clock-time=soon]")!;
    const head = h.querySelector("[data-card-head]")!;
    expect(head.contains(time)).toBe(true);
    expect(time.textContent).toBe("due tomorrow 14:30");
    expect(time.getBoundingClientRect().top).toBeLessThan(head.getBoundingClientRect().top + 24);
  });

  it("scenario 3: a behind PR reads one line with Restart merge; the explanation is the tooltip", async () => {
    const restart = vi.fn();
    const h = await draw(
      wrap(
        <PullRequestCard
          {...designPropsOf(waiting)}
          behind={{ count: 3, target: "main" }}
          onRestartMerge={restart}
        />,
      ),
    );
    const note = h.querySelector<HTMLElement>("[data-fix=behind]")!;
    const text = note.querySelector<HTMLElement>("[data-behind-text]")!;
    expect(text.textContent).toBe("3 commits behind main");
    expect(text.getAttribute("title")).toBe("Conflicts only show after a new merge");
    expect(note.textContent).not.toContain("conflicts only show");
    const lineHeight = parseFloat(getComputedStyle(text).lineHeight);
    expect(text.getBoundingClientRect().height).toBeLessThanOrEqual(lineHeight + 1);
    const link = [...note.querySelectorAll("button")].find(
      (b) => b.textContent === "Restart merge",
    )!;
    expect(link.getBoundingClientRect().top).toBeLessThan(text.getBoundingClientRect().bottom);
    await act(async () => link.click());
    expect(restart).toHaveBeenCalledTimes(1);
  });

  it("scenario 4: a run without tests or coverage shows nothing about them", async () => {
    const h = await draw(wrap(<PullRequestCard {...designPropsOf(waiting)} />));
    expect(h.querySelector("[data-tests]")).toBeNull();
    expect(h.querySelector("[data-foot]")).toBeNull();
    expect(h.textContent).not.toMatch(/\d+%|files/);
    const only = await draw(
      wrap(<PullRequestCard {...designPropsOf(waiting, { size: { files: 4, capped: true } })} />),
    );
    expect(only.querySelector("[data-tests]")).toBeNull();
    expect(only.querySelector("[data-size='']")!.textContent).toBe("4+ files");
  });

  it("draws a failure with its cause and the error as the tooltip", async () => {
    const h = await draw(
      wrap(
        <PullRequestCard
          {...designPropsOf(waiting, {
            failure: { text: "Failed at Run unit tests", tip: "Error: boom" },
          })}
        />,
      ),
    );
    const f = h.querySelector("[data-failure]")!;
    expect(f.textContent).toBe("Failed at Run unit tests");
    expect(f.getAttribute("title")).toBe("Error: boom");
  });
});

describe("021 US3: task branch icon, duplicate line, segment dates", () => {
  const task = { id: 5, title: "t", type: T.Task, state: DONE, assignee: "User 2" };
  const row = (branch?: { names: string[]; here: boolean; worktree: boolean }) => (
    <ul style={{ width: 300, listStyle: "none", margin: 0, padding: 0 }}>
      <TaskRow {...task} {...(branch ? { branch } : {})} />
    </ul>
  );

  it("scenario 1: a task without a branch has no icon and the avatar keeps its place", async () => {
    const h = await draw(row());
    expect(h.querySelector("[data-branch]")).toBeNull();
    expect(h.querySelector("li")!.lastElementChild!.getAttribute("aria-label")).toBe(
      "Assigned to User 2",
    );
  });

  it("scenario 2: a linked branch is the plain icon, never animated or the worktree one", async () => {
    const h = await draw(row({ names: ["a", "b"], here: false, worktree: false }));
    const icon = h.querySelector<HTMLElement>("[data-branch]")!;
    expect(icon.dataset["branch"]).toBe("linked");
    expect(icon.title).toBe("Linked branch\na\nb");
    expect(getComputedStyle(icon).animationName).toBe("none");
    expect(icon.nextElementSibling).toBe(h.querySelector("li")!.lastElementChild);
  });

  it("checked out here: the icon is animated", async () => {
    const h = await draw(row({ names: ["a"], here: true, worktree: false }));
    const icon = h.querySelector<HTMLElement>("[data-branch]")!;
    expect(icon.dataset["branch"]).toBe("here");
    expect(getComputedStyle(icon).animationName).not.toBe("none");
  });

  it("checked out in another worktree: the worktree icon, still", async () => {
    const h = await draw(row({ names: ["a"], here: false, worktree: true }));
    const icon = h.querySelector<HTMLElement>("[data-branch]")!;
    expect(icon.dataset["branch"]).toBe("worktree");
    expect(getComputedStyle(icon).animationName).toBe("none");
  });

  it("the card shows the duplicate line, muted, with the other item's title as tooltip", async () => {
    const props = cardProps(NORMAL, {
      links: [{ id: 14, text: "Duplicate of #14 · Done", tip: "Duplicate of #14: Points" }],
    });
    const h = await draw(
      <ul style={{ width: 300, listStyle: "none", margin: 0, padding: 0 }}>
        <WorkItemCard {...props} />
      </ul>,
    );
    const line = h.querySelector<HTMLElement>("[data-link]")!;
    expect(line.textContent).toBe("Duplicate of #14 · Done");
    expect(line.title).toBe("Duplicate of #14: Points");
  });

  it("a segment's date follows its text in the tooltip", async () => {
    const stations = CI_FAILED_MINE.map((st, i) =>
      i === 0 ? { ...st, date: "Mon 3 Dec 14:30" } : st,
    );
    const h = await draw(<MiniTrack stations={stations} />);
    const lines = h.querySelector<HTMLElement>("[role=img]")!.title.split("\n");
    expect(lines[0]).toMatch(/ · Mon 3 Dec 14:30$/);
    expect(lines.slice(1).join("\n")).not.toContain("Dec");
  });
});
