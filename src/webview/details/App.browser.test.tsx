import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import "./page.css";
import { DETAILS, NEXT_STEPS, detailsStatus } from "../../../design/data.ts";
import type { DetailsViewModel } from "../detailsProtocol.ts";
import {
  BROKEN,
  PHOTO_A,
  PHOTO_B,
  boxes,
  lettersOf,
  photoDrawn,
  photoGone,
  photoOf,
  rects,
  scroller,
  sendAvatars,
  wantedCount,
  wantedKeys,
} from "../testing/avatars.ts";
import { installHarness, type Harness } from "../testing/harness.ts";
import {
  SHARED_FLAGS,
  contextMenuOn,
  contextOf as sharedContextOf,
  sharedContext,
} from "../testing/menuContract.ts";
import { App } from "./App.tsx";

// The details page in a real browser (012 T030): each status, the links that post, Back and Pin.

let root: Root | undefined;
let host: HTMLDivElement | undefined;

async function mount(h: Harness, model?: DetailsViewModel) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<App />));
  if (model) await act(async () => h.send({ type: "model", seq: 0, model }));
}

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

const text = () => host?.textContent ?? "";

describe("details page (012 T030)", () => {
  it("says it is ready and shows loading until the model comes", async () => {
    const h = installHarness();
    await mount(h);
    expect(h.posted[0]).toEqual({ type: "ready" });
    expect(host?.querySelector('[aria-label="Loading the work item"]')).not.toBeNull();
  });

  it("draws a ready item: header, state bar, texts, tasks and fields", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    expect(host?.querySelector("h1")?.textContent).toBe("Pay with a saved card");
    expect(host?.querySelector('[aria-label="State"]')).not.toBeNull();
    expect(text()).toContain("Acceptance Criteria");
    expect(text()).toContain("Tasks");
    expect(text()).toContain("Call the payments API");
    expect(text()).toContain("Business Value");
  });

  it("draws the other processes' items", async () => {
    const h = installHarness();
    await mount(h, DETAILS.custom);
    expect(host?.querySelector("h1")?.textContent).toBe("Spike: points providers");
    expect(text()).toContain("Children");
    expect(text()).toContain("In Review");
  });

  it("an item that can't be read says so and retries with a reload", async () => {
    const h = installHarness();
    await mount(h, detailsStatus("unreadable"));
    expect(host?.querySelector('[role="alert"]')).not.toBeNull();
    expect(host?.textContent).toContain("#99 can’t be read");
    const retry = [...host!.querySelectorAll<HTMLElement>("button")].find(
      (b) => b.textContent === "Retry",
    )!;
    await userEvent.click(retry);
    expect(h.posted).toContainEqual({ type: "reload" });
  });

  it("signed out asks to sign in", async () => {
    const h = installHarness();
    await mount(h, detailsStatus("signedOut"));
    expect(text()).toContain("Sign in");
    const b = [...host!.querySelectorAll<HTMLElement>("button")].find(
      (x) => x.textContent === "Sign in",
    )!;
    await userEvent.click(b);
    expect(h.posted).toContainEqual({ type: "signIn" });
  });

  it("a status without a header is not drawn as an item", async () => {
    const h = installHarness();
    await mount(h, detailsStatus("loading"));
    expect(host?.querySelector("h1")).toBeNull();
  });

  it("every drawn target writes its menu context: header, task rows, dependencies, branches (017 T012)", async () => {
    const h = installHarness();
    const m: DetailsViewModel = {
      ...DETAILS.scrum,
      header: { ...DETAILS.scrum.header!, menuLevel: "requirement" },
      children: {
        ...DETAILS.scrum.children,
        rows: DETAILS.scrum.children.rows.map((r) => ({ ...r, menuLevel: "task" as const })),
      },
      branches: {
        canNewBranch: true,
        rows: [{ name: "25-card-picker", repoId: "repo-1" }, { name: "unlisted-branch" }],
      },
    };
    await mount(h, m);
    const ctx = (el: Element | null) =>
      JSON.parse(el?.getAttribute("data-vscode-context") ?? "null") as Record<string, unknown>;
    const headerId = m.header!.id;
    const header = ctx(host!.querySelector("header"));
    expect(header).toMatchObject({
      adoKind: "workItem",
      adoId: headerId,
      adoLevel: "requirement",
      adoTypeName: m.header!.type.name,
    });
    const row = host!.querySelector<HTMLElement>("li[data-id]")!;
    expect(ctx(row)).toMatchObject({
      adoKind: "workItem",
      adoId: Number(row.dataset["id"]),
      adoLevel: "task",
    });
    const branch = host!.querySelector<HTMLElement>("[data-branch]")!;
    expect(ctx(branch)).toMatchObject({
      adoKind: "branch",
      adoRepoId: "repo-1",
      adoBranch: "25-card-picker",
      adoWorkItem: headerId,
      adoHasWorkItem: true,
    });
    // A branch row with no repository is no target.
    expect(host!.querySelectorAll("[data-branch]").length).toBe(1);
  });

  it("the item's context is the shared one; a task row never inherits it; a context menu posts nothing (017 SC-001, SC-004)", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    const m = DETAILS.scrum;
    await act(async () =>
      h.send({ type: "menuFlags", flags: { [`workItem:${m.header!.id}`]: SHARED_FLAGS } }),
    );
    const header = host!.querySelector("header")!;
    expect(sharedContextOf(header)).toEqual(sharedContext(m.header!.id, m.header!.type.name));
    const row = host!.querySelector<HTMLElement>("li[data-id]")!;
    const own = sharedContextOf(row);
    expect(Object.keys(own).sort()).toEqual(Object.keys(sharedContextOf(header)).sort());
    expect(own).toMatchObject({
      adoId: Number(row.dataset["id"]),
      adoSameProject: false,
      adoCanAddTask: false,
      adoHasStateList: false,
      adoOnTimeline: false,
    });
    h.posted.length = 0;
    contextMenuOn(header);
    contextMenuOn(row);
    expect(h.posted).toEqual([]);
  });

  it("the pull request badge of a branch row is a pull request target (017)", async () => {
    const h = installHarness();
    await mount(h, {
      ...DETAILS.scrum,
      branches: {
        canNewBranch: true,
        rows: [
          {
            name: "25-card-picker",
            repoId: "Repo-1",
            pullRequests: [{ id: 57, isDraft: true, status: "Draft" }],
          },
        ],
      },
    });
    const badge = host!.querySelector<HTMLElement>("[data-pr-key]")!;
    expect(badge.dataset["prKey"]).toBe("repo-1/57");
    expect(sharedContextOf(badge)).toMatchObject({
      adoKind: "pullRequest",
      adoId: 57,
      adoKey: "repo-1/57",
      adoPrOpen: true,
      adoPrDraft: true,
    });
  });

  it("a breadcrumb or child link posts open with its id", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    await userEvent.click(
      host!.querySelector<HTMLElement>('nav button[aria-label^="Feature 23"]')!,
    );
    expect(h.posted).toContainEqual({ type: "open", id: 23 });
    const child = [...host!.querySelectorAll<HTMLElement>("button")].find(
      (b) => b.textContent === "Call the payments API",
    )!;
    await userEvent.click(child);
    expect(h.posted).toContainEqual({ type: "open", id: 26 });
  });

  it("the side column draws Before completion, Dependencies, Details in that order", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    const heads = [...host!.querySelectorAll("aside h2")].map((e) => e.textContent ?? "");
    expect(heads[0]).toContain("Before completion");
    expect(heads[1]).toBe("Dependencies");
    expect(heads[2]).toBe("Details");
    expect(text()).toContain("risk");
    expect(text()).toContain("Acceptance Criteria is empty");
  });

  it("an item with nothing in the way says so", async () => {
    const h = installHarness();
    await mount(h, DETAILS.agile);
    expect(text()).toContain("Nothing in the way");
    expect(text()).toContain("No predecessors or successors.");
  });

  it("a click on a predecessor posts open", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    const before = host!.querySelector<HTMLElement>('[aria-labelledby="details-before-heading"]')!;
    await userEvent.click(
      [...before.querySelectorAll<HTMLElement>("button")].find((b) =>
        b.textContent?.startsWith("#28"),
      )!,
    );
    expect(h.posted).toContainEqual({ type: "open", id: 28 });
    h.posted.length = 0;
    const deps = host!.querySelector<HTMLElement>('[aria-labelledby="details-deps-heading"]')!;
    await userEvent.click(
      [...deps.querySelectorAll<HTMLElement>("li")]
        .find((li) => li.querySelector('[aria-label^="Work item 31"], [aria-label*=" 31"]'))!
        .querySelector("button")!,
    );
    expect(h.posted).toContainEqual({ type: "open", id: 31 });
  });

  describe("hover cards on dependency rows (018 US5, FR-010)", () => {
    const rowOf = (id: number) =>
      [...host!.querySelectorAll<HTMLElement>('[aria-labelledby="details-deps-heading"] li')].find(
        (li) => li.getAttribute("data-id") === String(id),
      )!;
    const enter = (el: Element) =>
      act(async () => {
        el.dispatchEvent(
          new PointerEvent("pointerover", {
            bubbles: true,
            pointerType: "mouse",
            relatedTarget: document.body,
          }),
        );
      });
    const card = () => document.querySelector<HTMLElement>('[role="dialog"][aria-label^="#"]');

    const badgeOf = (id: number) => rowOf(id).querySelector<HTMLElement>("[data-hover-trigger]")!;

    it("hovering the ID badge opens its card with the state and the sprint; the rest of the row does not", async () => {
      const h = installHarness();
      await mount(h, DETAILS.scrum);
      const li = rowOf(31);
      expect(li).toBeDefined();
      await enter(li);
      await enter(li.querySelector("button")!);
      await new Promise((r) => setTimeout(r, 900));
      expect(card()).toBeNull();
      await enter(badgeOf(31));
      await vi.waitFor(() => expect(card()).not.toBeNull(), { timeout: 3000 });
      expect(card()!.getAttribute("aria-label")).toContain("#31");
      expect(card()!.textContent).toContain("State");
      expect(card()!.textContent).toContain("Sprint");
      expect(card()!.querySelector("[data-chain]")).toBeNull();
    });

    it("keyboard focus on the badge opens it and Escape closes it; the badge is a tab stop", async () => {
      const h = installHarness();
      await mount(h, DETAILS.scrum);
      const b = badgeOf(31).querySelector<HTMLElement>("button, [tabindex]")!;
      expect(b.tabIndex).toBe(0);
      await userEvent.tab();
      for (let i = 0; i < 80 && document.activeElement !== b; i++) await userEvent.tab();
      expect(document.activeElement).toBe(b);
      await vi.waitFor(() => expect(card()).not.toBeNull(), { timeout: 3000 });
      await userEvent.keyboard("{Escape}");
      await vi.waitFor(() => expect(card()).toBeNull(), { timeout: 3000 });
    });

    it("draws no card when the panel is 260 px wide or less", async () => {
      const h = installHarness();
      await mount(h, DETAILS.scrum);
      host!.style.width = "260px";
      await new Promise((r) => setTimeout(r, 100));
      await enter(badgeOf(31));
      await new Promise((r) => setTimeout(r, 900));
      expect(card()).toBeNull();
    });
  });

  it("the Details box folds the other fields, keeps the fold in the page state and unfolds back", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    expect(text()).toContain("Show 6 more fields");
    expect(text()).not.toContain("Backlog Priority");
    const more = () =>
      [...host!.querySelectorAll<HTMLElement>("button")].find((b) =>
        /^Show (\d|fewer)/.test(b.textContent ?? ""),
      )!;
    await userEvent.click(more());
    expect(text()).toContain("Not on the form");
    expect(text()).toContain("Backlog Priority");
    expect(more().textContent).toBe("Show fewer fields");
    expect(more().getAttribute("aria-expanded")).toBe("true");
    // A page mounted again from the saved state comes back unfolded.
    await act(async () => root?.unmount());
    host?.remove();
    await mount(h, DETAILS.scrum);
    expect(text()).toContain("Backlog Priority");
    await userEvent.click(more());
    expect(text()).not.toContain("Backlog Priority");
  });

  it("a child row draws the type tile and the state ring", async () => {
    const h = installHarness();
    await mount(h, DETAILS.custom);
    const row = host!.querySelector<HTMLElement>(".children-row")!;
    expect(row.querySelector('[role="img"]')).not.toBeNull();
    expect(row.querySelector('.children-state [role="img"]')).not.toBeNull();
  });

  const task = (id: number) => host!.querySelector<HTMLElement>(`li[data-id="${id}"]`)!;

  it("the tasks section counts the Completed ones and lists a row per task", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    const section = host!.querySelector<HTMLElement>('[aria-labelledby="details-tasks-heading"]')!;
    expect(section.querySelector("h2")?.textContent).toBe("Tasks1 of 3 done");
    expect(section.querySelectorAll("li[data-id]").length).toBe(3);
    expect(section.textContent).toContain("Add task");
    // Branches, then Tasks, then Activity in the main column.
    const heads = [...host!.querySelectorAll("main h2, section h2")].map((e) => e.id);
    expect(heads.indexOf("details-tasks-heading")).toBeLessThan(
      heads.indexOf("details-activity-heading"),
    );
  });

  it("a task state without confirmation posts moveState with the task's id and revision", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    await userEvent.click(task(27).querySelector<HTMLElement>('button[aria-haspopup="menu"]')!);
    const item = [...host!.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((b) =>
      b.textContent?.startsWith("In Progress"),
    )!;
    await userEvent.click(item);
    expect(h.posted).toContainEqual({
      type: "moveState",
      to: "In Progress",
      rev: 3,
      id: 27,
    });
  });

  it("a task title posts open", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    await userEvent.click(task(27).querySelector<HTMLElement>("button")!);
    expect(h.posted).toContainEqual({ type: "open", id: 27 });
  });

  it("Add task: Enter posts addTask with the title and no type", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    await userEvent.click(button("Add task"));
    await userEvent.keyboard("Wire the card list{Enter}");
    expect(h.posted).toContainEqual({
      type: "addTask",
      title: "Wire the card list",
    });
  });

  it("another task's write disables the state pills", async () => {
    const h = installHarness();
    const rows = DETAILS.scrum.children.rows.map((r) =>
      r.id === 26 ? { ...r, writing: "Done" } : r,
    );
    await mount(h, {
      ...DETAILS.scrum,
      children: { ...DETAILS.scrum.children, rows },
    });
    expect(
      task(27).querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')?.disabled,
    ).toBe(true);
  });

  it("a task's branch and PR icons are labelled when linked, absent otherwise (013)", async () => {
    const h = installHarness();
    const rows = DETAILS.scrum.children.rows.map((r) =>
      r.id === 26
        ? {
            ...r,
            branches: ["payments-web: 25-card-picker"],
            pullRequests: [{ id: 59, title: "Call the payments API" }, { id: 62 }],
          }
        : r,
    );
    await mount(h, {
      ...DETAILS.scrum,
      children: { ...DETAILS.scrum.children, rows },
    });
    const linked = task(26);
    const b = linked.querySelector<HTMLElement>('[aria-label^="Branches"]')!;
    const p = linked.querySelector<HTMLElement>('[aria-label^="Pull requests"]')!;
    expect(b.getAttribute("aria-label")).toBe("Branches: payments-web: 25-card-picker");
    expect(p.getAttribute("aria-label")).toBe("Pull requests: !59 Call the payments API, !62");
    expect(b.tabIndex).toBe(0);
    expect(b.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      task(27).querySelector('[aria-label^="Branches"], [aria-label^="Pull requests"]'),
    ).toBeNull();
  });

  it("the activity shows its heading with the count, and the chips filter", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    const section = host!.querySelector<HTMLElement>(
      '[aria-labelledby="details-activity-heading"]',
    )!;
    expect(section.querySelector("h2")?.textContent).toBe("Activity14 events");
    const chip = (label: string) =>
      [...section.querySelectorAll<HTMLElement>("button")].find((b) =>
        b.textContent?.startsWith(label),
      )!;
    expect(chip("All").getAttribute("aria-pressed")).toBe("true");
    expect(section.querySelectorAll("li").length).toBe(5);
    await userEvent.click(chip("CI"));
    expect(chip("CI").getAttribute("aria-pressed")).toBe("true");
    expect(section.textContent).toContain("failed on PR !57");
    expect(section.textContent).not.toContain("approved PR !57");
    await userEvent.click(chip("All"));
    await userEvent.click(
      [...section.querySelectorAll<HTMLElement>("button")].find((b) =>
        b.textContent?.startsWith("Show all"),
      )!,
    );
    expect(section.querySelectorAll("li").length).toBe(14);
    expect(h.saved()).toMatchObject({ activity: { kind: "all", all: true } });
  });

  it("a loading activity has no count; it is asked for once when it scrolls into view", async () => {
    const h = installHarness();
    const real = globalThis.IntersectionObserver;
    const watching: {
      callback: IntersectionObserverCallback;
      target: Element;
      gone: boolean;
    }[] = [];
    globalThis.IntersectionObserver = class {
      private entry: (typeof watching)[number] | undefined;
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.entry = { callback: this.callback, target, gone: false };
        watching.push(this.entry);
      }
      disconnect() {
        if (this.entry) this.entry.gone = true;
      }
      unobserve() {}
      takeRecords() {
        return [];
      }
    } as unknown as typeof IntersectionObserver;
    try {
      const model = {
        ...DETAILS.scrum,
        activity: {
          state: "notLoaded",
          events: [],
          kinds: [],
          spansYears: false,
        },
      } as DetailsViewModel;
      await mount(h, model);
      const asked = () =>
        h.posted.filter((m) => (m as { type: string }).type === "activityVisible");
      expect(asked().length).toBe(0);
      const live = watching.filter((w) => !w.gone);
      expect(live.length).toBe(1);
      const heading = host!.querySelector("#details-activity-heading")!;
      expect(heading.textContent).toBe("Activity");
      await act(async () => {
        live[0]!.callback(
          [
            {
              isIntersecting: false,
              target: live[0]!.target,
            } as IntersectionObserverEntry,
          ],
          {} as IntersectionObserver,
        );
      });
      expect(asked().length).toBe(0);
      await act(async () => {
        live[0]!.callback(
          [
            {
              isIntersecting: true,
              target: live[0]!.target,
            } as IntersectionObserverEntry,
          ],
          {} as IntersectionObserver,
        );
      });
      expect(asked().length).toBe(1);
      expect(live[0]!.gone).toBe(true);
      // The same item sent again (still not loaded) is not asked for twice.
      await act(async () => h.send({ type: "model", seq: 0, model }));
      expect(watching.filter((w) => !w.gone).length).toBe(0);
      expect(asked().length).toBe(1);
    } finally {
      globalThis.IntersectionObserver = real;
    }
  });

  it("Back reads Back to the item it returns to", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    expect(host!.querySelector('button[aria-label="Back to #23"]')).not.toBeNull();
  });

  it("Back and Pin post", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    await userEvent.click(host!.querySelector<HTMLElement>('button[aria-label="Back to #23"]')!);
    expect(h.posted).toContainEqual({ type: "back" });
    await userEvent.click(host!.querySelector<HTMLElement>('button[aria-label^="Pin"]')!);
    expect(h.posted).toContainEqual({ type: "pin" });
  });

  it("a pinned page offers Unpin and posts unpin", async () => {
    const h = installHarness();
    const pinned = {
      ...DETAILS.scrum,
      nav: { canGoBack: false, pinned: true },
    };
    await mount(h, pinned);
    const btn = host!.querySelector<HTMLElement>('button[aria-label^="Unpin"]')!;
    expect(btn.getAttribute("aria-label")).toBe(
      `Unpin: let #${pinned.header!.id} follow what is opened`,
    );
    expect(btn.getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(btn);
    expect(h.posted).toContainEqual({ type: "unpin" });
    expect(h.posted).not.toContainEqual({ type: "pin" });
  });

  it("a click on another state posts moveState with the revision", async () => {
    const h = installHarness();
    await mount(h, DETAILS.scrum);
    const done = [...host!.querySelectorAll<HTMLElement>('[aria-label="State"] button')].find((b) =>
      b.textContent?.includes("Done"),
    )!;
    await userEvent.click(done);
    expect(h.posted).toContainEqual({ type: "moveState", to: "Done", rev: 7 });
  });

  const segment = (name: string) =>
    [...host!.querySelectorAll<HTMLElement>('[aria-label="State"] button')].find((b) =>
      b.textContent?.includes(name),
    )!;
  const button = (label: string) =>
    [...host!.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent === label)!;

  const confirmDone = {
    ...DETAILS.scrum,
    stateBar: {
      ...DETAILS.scrum.stateBar!,
      states: DETAILS.scrum.stateBar!.states.map((o) =>
        o.name === "Done" ? { ...o, confirm: true } : o,
      ),
    },
  };

  it("a state that asks to confirm posts moveState only after Move", async () => {
    const h = installHarness();
    await mount(h, confirmDone);
    await userEvent.click(segment("Done"));
    expect(host!.querySelector('[role="alertdialog"]')?.textContent).toContain("to Done?");
    expect(h.posted.some((m) => (m as { type: string }).type === "moveState")).toBe(false);
    await userEvent.click(button("Move"));
    expect(h.posted).toContainEqual({ type: "moveState", to: "Done", rev: 7 });
  });

  it("Cancel and Escape write nothing", async () => {
    const h = installHarness();
    await mount(h, confirmDone);
    await userEvent.click(segment("Done"));
    await userEvent.click(button("Cancel"));
    expect(host!.querySelector('[role="alertdialog"]')).toBeNull();
    await userEvent.click(segment("Done"));
    await userEvent.keyboard("{Escape}");
    expect(host!.querySelector('[role="alertdialog"]')).toBeNull();
    expect(h.posted.some((m) => (m as { type: string }).type === "moveState")).toBe(false);
  });

  it("a conflict offers Reload, which posts reload", async () => {
    const h = installHarness();
    const model = {
      ...DETAILS.scrum,
      stateBar: { ...DETAILS.scrum.stateBar!, conflict: true },
    };
    await mount(h, model);
    await userEvent.click(button("Reload"));
    expect(h.posted).toContainEqual({ type: "reload" });
  });

  it("keeps what the reader unfolded in the saved state", async () => {
    const h = installHarness("dark", {
      scroll: 0,
      folds: { Description: true },
    });
    await mount(h, DETAILS.scrum);
    await act(async () => h.send({ type: "model", seq: 0, model: DETAILS.scrum }));
    expect(h.saved()).toMatchObject({ folds: { Description: true } });
  });

  it("next steps: the track, the highlighted action and the linked branches", async () => {
    const h = installHarness();
    await mount(h, NEXT_STEPS.createPullRequest);
    expect(host?.querySelector('[aria-label="Track"]')).not.toBeNull();
    expect(host?.querySelector('[aria-label="Branches"]')?.children.length).toBe(2);
    expect(text()).toContain("checked out");
    // The buttons are in the header, none in the body.
    const head = host!.querySelector("header")!;
    const find = (scope: Element) =>
      [...scope.querySelectorAll<HTMLElement>("button")].filter(
        (x) => x.textContent === "Create pull request",
      );
    expect(find(host!).length).toBe(1);
    expect(find(head).length).toBe(1);
    expect(host!.querySelector(".dpanel")?.querySelector("button")).toBeNull();
    expect(head.querySelector('[aria-label="Actions"]')).not.toBeNull();
    await userEvent.click(find(head)[0]!);
    expect(h.posted).toContainEqual({
      type: "action",
      action: "createPullRequest",
    });
  });

  it("the track: six stations, the one to look at named, six columns wide, three medium, two narrow", async () => {
    const h = installHarness();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root!.render(<App />));
    await act(async () => h.send({ type: "model", seq: 0, model: NEXT_STEPS.createPullRequest }));
    const steps = host.querySelector<HTMLElement>('[aria-label="Track"]')!;
    expect(steps.children).toHaveLength(6);
    const look = host.querySelector("[data-track]")!.getAttribute("data-look-at");
    expect(steps.querySelector(`[data-station="${look}"]`)?.getAttribute("aria-label")).toMatch(
      /: (your move|in flight|not reached)/,
    );
    host.style.width = "300px";
    expect(getComputedStyle(steps).gridTemplateColumns.split(" ")).toHaveLength(2);
    host.style.width = "560px";
    expect(getComputedStyle(steps).gridTemplateColumns.split(" ")).toHaveLength(3);
    host.style.width = "800px";
    expect(getComputedStyle(steps).gridTemplateColumns.split(" ")).toHaveLength(6);
  });

  it("the track says +N PRs when several are open", async () => {
    const h = installHarness();
    await mount(h, {
      ...NEXT_STEPS.createPullRequest,
      track: { ...NEXT_STEPS.createPullRequest.track!, morePrs: 2 },
    });
    expect(host?.querySelector("[data-caption]")?.textContent).toBe("+2 more PRs");
  });

  it("an item not listed: no track; the more menu has All actions… and Reload (the header opens the web)", async () => {
    const h = installHarness();
    await mount(h, NEXT_STEPS.notListed);
    expect(host?.querySelector('[aria-label="Track"]')).toBeNull();
    expect(
      host?.querySelector("header")?.querySelector('[aria-label="More actions"]'),
    ).not.toBeNull();
    await userEvent.click(host!.querySelector('[aria-label="More actions"]')!);
    const items = [...host!.querySelectorAll<HTMLElement>('[role="menuitem"]')].map(
      (x) => x.textContent,
    );
    expect(items).toEqual(["All actions…", "Reload"]);
    h.posted.length = 0;
    await userEvent.click(host!.querySelector<HTMLElement>('[role="menuitem"]')!);
    expect(h.posted).toEqual([{ type: "allActions" }]);
  });

  it("no branch section when none is linked", async () => {
    const h = installHarness();
    await mount(h, NEXT_STEPS.createBranch);
    expect(text()).not.toContain("Branches");
    expect(host?.querySelector('[aria-label="Branches"]')).toBeNull();
  });

  it("New branch: on the Branches heading, a click sends the action, then it says it is running", async () => {
    const h = installHarness();
    const model = {
      ...NEXT_STEPS.createBranch,
      branches: { rows: [], canNewBranch: true },
    };
    await mount(h, model);
    expect(text()).toContain("No branch linked yet.");
    const btn = [...host!.querySelectorAll<HTMLElement>("section button")].find(
      (x) => x.textContent === "New branch",
    )!;
    await userEvent.click(btn);
    expect(h.posted).toContainEqual({ type: "action", action: "newBranch" });
    expect(text()).toContain("Creating branch…");
    expect(
      [...host!.querySelectorAll("section button")].some((x) => x.textContent === "New branch"),
    ).toBe(false);
  });

  it("an unlisted item with branches has no New branch button", async () => {
    const h = installHarness();
    await mount(h, NEXT_STEPS.createPullRequest);
    expect(host?.querySelector('[aria-label="Branches"]')).not.toBeNull();
    expect(text()).not.toContain("New branch");
  });

  it("branch rows: a PR badge opens it and Create PR creates it", async () => {
    const h = installHarness();
    const model = {
      ...NEXT_STEPS.createBranch,
      branches: {
        canNewBranch: false,
        rows: [
          {
            name: "feat/a",
            repository: "example-web",
            repoId: "r1",
            pullRequests: [{ id: 57, isDraft: false, status: "Waiting for 1 approval" }],
          },
          {
            name: "feat/b",
            repository: "example-web",
            repoId: "r1",
            canCreatePullRequest: true as const,
          },
        ],
      },
    };
    await mount(h, model);
    await userEvent.click(host!.querySelector('button[aria-label^="Pull request 57"]')!);
    expect(h.posted).toContainEqual({
      type: "branchAction",
      action: "openPullRequest",
      repoId: "r1",
      branch: "feat/a",
      prId: 57,
    });
    const create = [...host!.querySelectorAll<HTMLElement>("section button")].find(
      (x) => x.textContent === "Create PR",
    )!;
    await userEvent.click(create);
    expect(h.posted).toContainEqual({
      type: "branchAction",
      action: "createPullRequest",
      repoId: "r1",
      branch: "feat/b",
    });
  });
});

// ---- 016 US1: photos on the details page (T022) -----------------------------------------------

describe("avatars on the details page (016 T022)", () => {
  const ADA1 = "aad.ada-1";
  const ADA2 = "aad.ada-2";
  const GRACE = "aad.grace";
  const FAY = "aad.fay";
  const ME = "aad.me";
  const base = DETAILS.scrum;
  const model = (
    over: { assignee?: { name: string; personKey?: string }; me?: boolean } = {},
  ): DetailsViewModel => ({
    ...base,
    header: {
      ...base.header!,
      assignee: over.assignee ?? { name: "Ada Lovelace", personKey: ADA1 },
    },
    children: {
      ...base.children,
      rows: base.children.rows.map((r, i) => ({
        ...r,
        ...(i === 0
          ? { assignee: "Ada Lovelace", personKey: ADA1 }
          : i === 1
            ? { assignee: "Ada Lovelace", personKey: ADA2 }
            : { assignee: "Nora Nokey" }),
      })),
    },
    beforeCompletion: {
      items: base.beforeCompletion.items.map((it) =>
        it.kind === "predecessor" ? { ...it, assignee: "Grace Hopper", personKey: GRACE } : it,
      ),
    },
    fields: {
      ...base.fields,
      groups: base.fields.groups.map((g) => ({
        ...g,
        rows: g.rows.map((r) =>
          r.label === "Created"
            ? {
                ...r,
                value: { ...r.value, kind: "person", name: "Fay Broken", personKey: FAY } as never,
              }
            : r.label === "Changed"
              ? { ...r, value: { ...r.value, kind: "person", name: "You" } as never }
              : r,
        ),
      })),
    },
  });
  const within = (sel: string) => host!.querySelector<HTMLElement>(sel)!;
  const header = () => within("header");
  const before = () => within('[aria-labelledby="details-before-heading"]');
  const fields = () => within('[aria-labelledby="details-fields-heading"]');
  const tasks = () => within('[aria-labelledby="details-tasks-heading"]');

  it("asks for the keys drawn, once each", async () => {
    const h = installHarness();
    await mount(h, model());
    await vi.waitFor(() => expect(wantedKeys(h).sort()).toEqual([ADA1, ADA2, FAY, GRACE].sort()));
    const asked = wantedCount(h);
    await act(async () => sendAvatars(h, { [ADA1]: PHOTO_A }));
    expect(wantedCount(h)).toBe(asked);
  });

  it("the header, the Before completion list, the Details box and the tasks show the photo", async () => {
    const h = installHarness();
    await mount(h, model());
    await act(async () => sendAvatars(h, { [ADA1]: PHOTO_A, [GRACE]: PHOTO_B, [FAY]: PHOTO_B }));
    for (const box of [boxes(header())[0]!, boxes(before())[0]!, boxes(fields(), "Fay Broken")[0]!])
      await photoDrawn(box);
    expect(photoOf(boxes(header())[0]!)).toBe(PHOTO_A);
    expect(photoOf(boxes(before(), "Grace Hopper")[0]!)).toBe(PHOTO_B);
    expect(photoOf(boxes(fields(), "Fay Broken")[0]!)).toBe(PHOTO_B);
    expect(photoOf(boxes(tasks(), "Ada Lovelace")[0]!)).toBe(PHOTO_A);
  });

  it("a photo moves nothing and keeps scroll, focus and the Details fold", async () => {
    const h = installHarness();
    await mount(h, model());
    await userEvent.click(
      [...host!.querySelectorAll<HTMLElement>("button")].find((b) =>
        /^Show \d+ more fields/.test(b.textContent ?? ""),
      )!,
    );
    const focus = [...host!.querySelectorAll<HTMLElement>("button")].find(
      (b) => b.textContent === "Call the payments API",
    )!;
    focus.focus();
    const sc = scroller(focus);
    sc.scrollTop = 40;
    const top = sc.scrollTop;
    expect(top).toBeGreaterThan(0);
    const all = () => [
      ...rects(boxes(host!)),
      ...rects(host!.querySelectorAll("h1, h2, li, button")),
    ];
    const rectsBefore = all();
    await act(async () =>
      sendAvatars(h, { [ADA1]: PHOTO_A, [ADA2]: PHOTO_B, [GRACE]: PHOTO_B, [FAY]: PHOTO_A }),
    );
    await photoDrawn(boxes(header())[0]!);
    expect(all()).toEqual(rectsBefore);
    expect(sc.scrollTop).toBe(top);
    expect(document.activeElement).toBe(focus);
    expect(text()).toContain("Backlog Priority");
  });

  it("shows initials with no photo, a photo that cannot be drawn and a person known by name", async () => {
    const h = installHarness();
    await mount(h, model());
    await act(async () => sendAvatars(h, { [ADA1]: PHOTO_A, [FAY]: BROKEN, [GRACE]: null }));
    await photoDrawn(boxes(header())[0]!);
    const fay = boxes(fields(), "Fay Broken")[0]!;
    await photoGone(fay);
    expect(lettersOf(fay)).toBe("FB");
    const grace = boxes(before(), "Grace Hopper")[0]!;
    expect(lettersOf(grace)).toBe("GH");
    expect(photoOf(grace)).toBeNull();
    const nora = boxes(tasks(), "Nora Nokey")[0]!;
    expect(lettersOf(nora)).toBe("NN");
    expect(photoOf(nora)).toBeNull();
  });

  it("two people of one name show their own photos (the children list)", async () => {
    const h = installHarness();
    await mount(h, model());
    await act(async () => sendAvatars(h, { [ADA1]: PHOTO_A, [ADA2]: PHOTO_B }));
    const [first, second] = boxes(tasks(), "Ada Lovelace");
    await photoDrawn(first!);
    await photoDrawn(second!);
    expect(photoOf(first!)).toBe(PHOTO_A);
    expect(photoOf(second!)).toBe(PHOTO_B);
  });

  it("a full message empties the map and the page asks again", async () => {
    const h = installHarness();
    await mount(h, model());
    await act(async () => sendAvatars(h, { [ADA1]: PHOTO_A, [GRACE]: PHOTO_B }));
    await photoDrawn(boxes(header())[0]!);
    const asked = wantedKeys(h).length;
    await act(async () => sendAvatars(h, { [GRACE]: PHOTO_B }, { full: true }));
    await photoGone(boxes(header())[0]!);
    expect(lettersOf(boxes(header())[0]!)).toBe("AL");
    await photoDrawn(boxes(before(), "Grace Hopper")[0]!);
    await vi.waitFor(() =>
      expect(wantedKeys(h).slice(asked).sort()).toEqual([ADA1, ADA2, FAY, GRACE].sort()),
    );
  });

  it('"You" shows the user\'s photo in the header and the Details box', async () => {
    const h = installHarness();
    await mount(h, model({ assignee: { name: "You" } }));
    expect(lettersOf(header().querySelector('[aria-label="Assigned to you"]')!)).toBe("Y");
    await act(async () => sendAvatars(h, { [ME]: PHOTO_A }, { me: ME }));
    const mine = [...header().querySelectorAll('[aria-label="Assigned to you"]')];
    await photoDrawn(mine[0]!);
    expect(photoOf(mine[0]!)).toBe(PHOTO_A);
    const changed = [...fields().querySelectorAll('[aria-label="Assigned to you"]')];
    await photoDrawn(changed[0]!);
    expect(photoOf(changed[0]!)).toBe(PHOTO_A);
  });

  it("the children list of another process draws the photo too", async () => {
    const h = installHarness();
    const custom = DETAILS.custom;
    await mount(h, {
      ...custom,
      children: {
        ...custom.children,
        rows: custom.children.rows.map((r, i) =>
          i === 0 ? { ...r, assignee: "Ada Lovelace", personKey: ADA1 } : r,
        ),
      },
    });
    await act(async () => sendAvatars(h, { [ADA1]: PHOTO_A }));
    const box = boxes(host!, "Ada Lovelace")[0]!;
    await photoDrawn(box);
    expect(photoOf(box)).toBe(PHOTO_A);
  });

  it("photos off: initials within a second, nothing moves, no reload; on: photos return (SC-005)", async () => {
    const h = installHarness();
    await mount(h, model({ assignee: { name: "You" } }));
    await act(async () =>
      sendAvatars(h, { [ADA1]: PHOTO_A, [GRACE]: PHOTO_B, [ME]: PHOTO_A }, { me: ME }),
    );
    const mine = () => header().querySelector<HTMLElement>('[aria-label="Assigned to you"]')!;
    await photoDrawn(mine());
    await photoDrawn(boxes(before(), "Grace Hopper")[0]!);
    const all = () => [
      ...rects(boxes(host!)),
      ...rects(host!.querySelectorAll("h1, h2, li, button")),
    ];
    const rectsBefore = all();
    const asked = wantedCount(h);
    const readies = () => h.posted.filter((m) => (m as { type?: string }).type === "ready").length;
    const ready = readies();
    const t0 = performance.now();
    await act(async () => sendAvatars(h, {}, { enabled: false, full: true }));
    await photoGone(mine());
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(lettersOf(mine())).toBe("Y");
    expect(lettersOf(boxes(before(), "Grace Hopper")[0]!)).toBe("GH");
    expect(host!.querySelectorAll("img[src^='data:image']")).toHaveLength(0);
    expect(all()).toEqual(rectsBefore);
    expect(wantedCount(h)).toBe(asked);
    expect(readies()).toBe(ready);
    await act(async () =>
      sendAvatars(h, { [GRACE]: PHOTO_B, [ME]: PHOTO_A }, { me: ME, enabled: true, full: true }),
    );
    await photoDrawn(mine());
    await photoDrawn(boxes(before(), "Grace Hopper")[0]!);
    expect(all()).toEqual(rectsBefore);
    await vi.waitFor(() => expect(wantedCount(h)).toBeGreaterThan(asked));
  });
});
