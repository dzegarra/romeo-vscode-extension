import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { expect, userEvent, waitFor } from "storybook/test";
import "./page.css";
import { App } from "./App.tsx";
import {
  BASIC,
  ERROR,
  FIRST_LOAD,
  LINKED,
  NOT_READ,
  ONE_CADENCE,
  planModelMessage,
  planModelOf,
  RELEASE_LONG,
  SIX_ITEMS,
  SIX_SUGGESTIONS,
  SUGGESTIONS,
  sixAnswer,
  suggestionAnswer,
  assignAnswer,
  CAPACITY_SUGGESTIONS,
  FIT_PLAN,
  FIT_SUGGESTIONS,
  PARENT_SUGGESTIONS,
  parentAnswer,
  THREE_CADENCES,
  TODAY,
  TWO_CADENCES,
  twoWeeks,
  withLinks,
} from "./fixtures.ts";
import {
  CAPACITY_BY_PERSON,
  CAPACITY_BY_TEAM_RELEASE_LONG,
  CAPACITY_BY_TEAM_ESTIMATES,
  CAPACITY_BY_TEAM_TASK_HOURS,
  CAPACITY_OFF,
} from "./capacityFixtures.ts";
import { SHARED_DATA } from "./sharedFixtures.ts";
import { ONE } from "../components/SprintDialog/fixtures.ts";
import { SYNC_ROWS } from "../components/SyncDialog/syncFixtures.stories.ts";
import { largeCapacityFixture } from "./largeFixture.ts";
import {
  CANDIDATES,
  FEATURE,
  TARGET,
} from "../components/ReleaseMoveDialog/releaseFixtures.stories.ts";
import { EPIC_PART, SPLIT } from "../components/SplitDialog/splitFixtures.stories.ts";
import type { PlannerHostMessage } from "../plannerProtocol.ts";
import type { FindState } from "../../core/find/query.ts";

// Screens: the real planner page (App) fed the host's messages, at a wide width so the board scrolls.
// What is drawn here is what ships. Use the theme switch for dark and light.

interface ScreenProps {
  messages: PlannerHostMessage[];
  width: number;
  height?: number;
  /** Unfolds the first group and card; with `hold`, also holds the card 104 over the lane of Team A (a drag not yet dropped). */
  unfold?: boolean;
  hold?: boolean;
  /** Ids of the groups and cards the page opens with. */
  opened?: number[];
  /** The page of the bundle; "capacity" is the Capacity planner (035). */
  view?: "release" | "capacity";
  /** The page opens with this saved search (042). */
  find?: FindState;
  /** The match that is current in it, by its token (`item:104`). */
  findCurrent?: string;
  /** The Capacity planner opens on the Members capacity view (045). */
  members?: boolean;
  /** The Capacity planner opens with compact rows. */
  compact?: boolean;
  /** Drags the first card of a locked plan, so the hint shows; the pointer stays on it, which stops its time. */
  lockedDrag?: boolean;
  /** Keeps the "Moved" message: the pointer stays on it, and it stays inside the screen's box. */
  stay?: boolean;
}

function installApi(
  members = false,
  compact = false,
  opened: number[] = [],
  search: { find?: FindState | undefined; findCurrent?: string | undefined } = {},
): void {
  const g = globalThis as { acquireVsCodeApi?: () => unknown; __vscodeApi?: unknown };
  g.acquireVsCodeApi = () => ({
    postMessage: () => undefined,
    getState: () => ({
      members,
      ...(search.find ? search : {}),
      open: opened,
      groupsOpen: opened,
      ...(compact ? { density: "compact" } : {}),
    }),
    setState: <T,>(s: T): T => s,
  });
  delete g.__vscodeApi;
}

function Screen({
  messages,
  width,
  height = 640,
  unfold,
  hold,
  opened,
  view,
  find,
  findCurrent,
  members,
  compact,
  lockedDrag,
  stay,
}: ScreenProps) {
  useState(() => installApi(members, compact, opened, { find, findCurrent }));
  useEffect(() => {
    for (const data of messages) window.dispatchEvent(new MessageEvent("message", { data }));
  }, [messages]);
  useEffect(() => {
    if (!unfold) return undefined;
    const timer = window.setTimeout(() => {
      document.querySelector<HTMLElement>('[data-tip="epic"]')?.click();
      window.setTimeout(() => {
        document.querySelector<HTMLElement>('[data-tip="feature"]')?.click();
        if (!hold) return;
        window.setTimeout(() => {
          const card = document.querySelector<HTMLElement>('[data-tip="item"][data-id="104"]');
          const lane = document.querySelector<HTMLElement>('[data-lane="Team A"]');
          if (!card || !lane) return;
          const from = card.getBoundingClientRect();
          const to = { x: lane.getBoundingClientRect().left + 520, y: from.top + 10 };
          card.dispatchEvent(
            new PointerEvent("pointerdown", {
              bubbles: true,
              button: 0,
              clientX: from.left + 10,
              clientY: from.top + 6,
            }),
          );
          for (const p of [{ x: from.left + 30, y: from.top + 20 }, to])
            window.dispatchEvent(new PointerEvent("pointermove", { clientX: p.x, clientY: p.y }));
        }, 100);
      }, 100);
    }, 100);
    return () => window.clearTimeout(timer);
  }, [unfold, hold]);
  useEffect(() => {
    if (!lockedDrag && !stay) return undefined;
    // Once the board (and, with `unfold`, its cards) is drawn.
    const timer = window.setTimeout(() => {
      if (stay) {
        document
          .querySelector('[role="dialog"] p')
          ?.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
        return;
      }
      const card = document.querySelector<HTMLElement>(
        view === "capacity" ? '[data-tip="item"]' : '[data-tip="item"][data-id="104"]',
      );
      if (!card) return;
      const box = card.getBoundingClientRect();
      const at = (target: EventTarget, type: string, dx: number) =>
        target.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            button: 0,
            clientX: box.left + 10 + dx,
            clientY: box.top + 6,
          }),
        );
      at(card, "pointerdown", 0);
      at(window, "pointermove", 30);
      at(window, "pointerup", 30);
      window.setTimeout(() => {
        document
          .querySelector('[aria-label="The plan is locked"] button')
          ?.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }));
      }, 100);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [lockedDrag, stay, view]);
  return (
    <div
      style={{
        // The message is fixed to the view: a transform keeps it in this box.
        ...(stay ? { transform: "translateZ(0)" } : {}),
        width,
        maxWidth: "100%",
        height,
        overflow: "hidden",
        border: "1px solid var(--hairline)",
        borderRadius: 4,
      }}
    >
      <App today={TODAY} {...(view ? { view } : {})} />
    </div>
  );
}

const meta = {
  title: "Screens/Planner",
  component: Screen,
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Screen>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Before the first plan: grey lanes where the board will be. */
export const FirstLoad: Story = { args: { messages: FIRST_LOAD, width: 1100 } };

/** Two teams share one cadence: one header row of sprints. */
export const OneCadence: Story = { args: { messages: ONE_CADENCE, width: 1100 } };

/** Two and three week teams: two header rows. */
export const TwoCadences: Story = {
  args: { messages: TWO_CADENCES, width: 1100 },
};

/** Two, three and four week teams: three header rows. */
export const ThreeCadences: Story = { args: { messages: THREE_CADENCES, width: 1100 } };

/** A team without sprints beside teams with them (060): its own header row, cards across the release, links to Team A. */
const releaseLong = {
  messages: RELEASE_LONG,
  width: 700,
  height: 900,
  opened: [100, 101, 200, 201, 800, 801],
};
export const ReleaseLongTeam: Story = { args: releaseLong };
export const ReleaseLongTeamLight: Story = { args: releaseLong, globals: { theme: "light" } };

/** Basic: no group level above the cards. */
export const Basic: Story = { args: { messages: BASIC, width: 1100 } };

/** The plan could not be read and none is kept: the message and Retry. */
export const ErrorState: Story = { args: { messages: ERROR, width: 1100, height: 360 } };

/** A team that could not be read: its lane says why (PLANNER-191). */
export const NotReadLane: Story = { args: { messages: NOT_READ, width: 1100, height: 780 } };

/** Edit plan on, one move writing: the lock shows "Editing", the card waits, the footer says how far, Changes is there (032 T027). The epics are unfolded so the pending card shows. */
export const Editing: Story = {
  tags: ["readme"],
  parameters: {
    readme: {
      alt: "The release planner while you edit the plan: a card moving to another sprint and the list of changes",
    },
  },
  args: {
    width: 1100,
    unfold: true,
    messages: [
      ...ONE_CADENCE,
      { type: "lockState", locked: false, remainingMinutes: 9 },
      { type: "pending", ids: [104] },
      { type: "writeProgress", group: "g1", done: 1, total: 3 },
      {
        type: "changes",
        groups: [
          {
            id: "g0",
            at: TODAY * 86_400_000,
            title: "Move Show the order total",
            lines: [{ id: 105, field: "Iteration", old: "Sprint 2", new: "Sprint 3", rev: 3 }],
            state: "applied",
          },
        ],
      },
    ],
  },
};

/** Edit plan on, a card held over a sprint of its lane: the lane's days and that sprint's header in blue, the label above the card (032 T027). */
export const Dropping: Story = {
  args: {
    width: 1100,
    unfold: true,
    hold: true,
    messages: [...ONE_CADENCE, { type: "lockState", locked: false, remainingMinutes: 9 }],
  },
};

/** Creating sprints (040), at the planner's 700 px: the button on a hovered projected sprint of the header. */
const creatable = [
  ...TWO_CADENCES,
  { type: "lockState", locked: false, remainingMinutes: 9 } as const,
];
/** The dialog of the two-week cadence of this plan: its projected sprints, under its release. */
const next = twoWeeks.sprints.filter((sprint) => sprint.projected);
const last = twoWeeks.sprints.filter((sprint) => !sprint.projected).at(-1);
const parent = "Project\\Release 3";
const sprintDialog: PlannerHostMessage = {
  type: "sprintDialog",
  dialog: {
    cadence: twoWeeks.key,
    from: next[0]?.start ?? 0,
    count: 1,
    min: 1,
    drafts: next.map(({ name, start, end }) => ({
      start,
      end,
      iterations: [
        { name, parent, teams: twoWeeks.teams, after: `${parent}\\${last?.name ?? ""}` },
      ],
    })),
    context: {
      ...ONE.context,
      usual: {},
      previousEnd: last?.end ?? 0,
      previousLabel: last?.name ?? "",
      labels: next.map((sprint) => sprint.name),
    },
  },
};
/** Shows the end of the release, where the projected sprints are. */
const toTheEnd = async (canvasElement: HTMLElement): Promise<void> => {
  await new Promise((r) => setTimeout(r, 300));
  canvasElement.querySelector<HTMLElement>(".pl-scroll")?.scrollTo({ left: 10_000 });
};
export const CreateSprintButton: Story = {
  args: { width: 700, messages: creatable },
  play: async ({ canvasElement }) => {
    await toTheEnd(canvasElement);
    // Holds the hover look, which a screenshot cannot.
    canvasElement
      .querySelector('button[aria-label="Create Sprint 5…"]')
      ?.closest("[title]")
      ?.setAttribute("data-force", "hover");
  },
};
export const CreateSprintButtonLight: Story = {
  ...CreateSprintButton,
  globals: { theme: "light" },
};

/** A card held over a projected sprint: an allowed drop that says what it creates (040/FR-015). */
export const DropCreatesSprint: Story = {
  args: { width: 700, height: 700, messages: creatable, opened: [100, 101] },
  play: async ({ canvasElement }) => {
    await toTheEnd(canvasElement);
    const area = canvasElement.querySelector<HTMLElement>(".pl-scroll");
    const target = canvasElement
      .querySelector('button[aria-label="Create Sprint 5…"]')
      ?.getBoundingClientRect();
    area?.scrollTo({ left: 0 });
    await new Promise((r) => setTimeout(r, 200));
    const card = canvasElement.querySelector<HTMLElement>('[data-tip="item"][data-id="104"]');
    if (!target || !card) return;
    const from = card.getBoundingClientRect();
    const move = (type: string, on: EventTarget, x: number, y: number) =>
      on.dispatchEvent(
        new PointerEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y }),
      );
    move("pointerdown", card, from.left + 10, from.top + 6);
    move("pointermove", window, from.left + 30, from.top + 6);
    area?.scrollTo({ left: 10_000 });
    await new Promise((r) => setTimeout(r, 200));
    move("pointermove", window, target.left + target.width / 2, from.top + 6);
  },
};
export const DropCreatesSprintLight: Story = {
  ...DropCreatesSprint,
  globals: { theme: "light" },
};

/** The dialog the button opens. */
export const CreateSprintDialog: Story = {
  args: {
    width: 700,
    messages: [...creatable, sprintDialog],
  },
};
export const CreateSprintDialogLight: Story = {
  ...CreateSprintDialog,
  globals: { theme: "light" },
};

/** While the writes run: the footer counts them and the cells being made show it. */
export const CreatingSprints: Story = {
  args: { width: 700, messages: [...creatable, sprintDialog] },
  play: async ({ canvasElement }) => {
    await new Promise((r) => setTimeout(r, 300));
    document.querySelector<HTMLButtonElement>('[data-testid="create-sprints"]')?.click();
    for (const data of [
      { type: "sprintDialog", dialog: null },
      { type: "writeProgress", group: "g1", done: 1, total: 3, what: "sprints" },
    ])
      window.dispatchEvent(new MessageEvent("message", { data }));
    await toTheEnd(canvasElement);
  },
};
export const CreatingSprintsLight: Story = { ...CreatingSprints, globals: { theme: "light" } };

// The Capacity planner (035): its own panel, the page booted with `view: "capacity"`; 740 px as the approved boards.

/** Task hours, By team: a meter in hours on each person's sprint, no pool lanes. */
export const CapacityByTeamTaskHours: Story = {
  tags: ["readme"],
  parameters: {
    readme: {
      alt: "The capacity planner comparing task hours with each team's and person's capacity",
    },
  },
  args: { messages: CAPACITY_BY_TEAM_TASK_HOURS, width: 740, height: 760, view: "capacity" },
};

/** User Story estimates, By team: activity groups with their thick bars, the pool lane last, "N without activity". */
export const CapacityByTeamEstimates: Story = {
  args: { messages: CAPACITY_BY_TEAM_ESTIMATES, width: 740, height: 906, view: "capacity" },
};

/** By person: one section per person with the bar over all their teams, then Unassigned at the bottom. */
export const CapacityByPerson: Story = {
  args: { messages: CAPACITY_BY_PERSON, width: 740, height: 816, view: "capacity" },
};

/** By team with a team without sprints (060): its one sprint is the release iteration, with a meter per person. */
const capacityReleaseLong = {
  messages: CAPACITY_BY_TEAM_RELEASE_LONG,
  width: 700,
  height: 1000,
  view: "capacity" as const,
};
export const CapacityByTeamReleaseLong: Story = { args: capacityReleaseLong };
export const CapacityByTeamReleaseLongLight: Story = {
  args: capacityReleaseLong,
  globals: { theme: "light" },
};

/** Compact rows: 24 px cards with the title alone, one-line row labels. */
export const CapacityByTeamCompact: Story = {
  args: { ...CapacityByTeamEstimates.args, compact: true },
};
export const CapacityByPersonCompact: Story = {
  args: { ...CapacityByPerson.args, compact: true },
};

/** Capacity Off: no meters, bars, pools or drawer, and the header asks how to count capacity. */
export const CapacityOff: Story = {
  args: { messages: CAPACITY_OFF, width: 740, height: 360, view: "capacity" },
};

// Edit mode (059): both planners at a panel's minimum, locked and editing, with changes and dates to sync.
const CHANGES: PlannerHostMessage = {
  type: "changes",
  groups: [
    {
      id: "g0",
      at: TODAY * 86_400_000,
      title: "Move Show the order total",
      lines: [{ id: 105, field: "Iteration", old: "Sprint 2", new: "Sprint 3", rev: 3 }],
      state: "applied",
    },
  ],
};
const UNLOCKED: PlannerHostMessage = { type: "lockState", locked: false, remainingMinutes: 5 };
const RELEASE_DATES: PlannerHostMessage[] = [
  { type: "loading", loading: false },
  planModelMessage({ ...planModelOf(ONE_CADENCE), dateFields: true }),
  { type: "dateMismatches", features: 2, epics: 1, items: SYNC_ROWS },
  CHANGES,
];
const light = { globals: { theme: "light" } };

/** A search on the Capacity planner (042/FR-017): "export" matches two cards, the first one current; the rest
 * fades, with the meters of the rows and groups that hold none. */
const capacitySearch = {
  ...CapacityByTeamTaskHours.args,
  width: 700,
  height: 906,
  find: { text: "export", filters: [] },
  findCurrent: "item:1211",
};
export const CapacityByTeamSearch: Story = { args: capacitySearch };
export const CapacityByTeamSearchLight: Story = { args: capacitySearch, ...light };
const personSearch = { ...capacitySearch, messages: CAPACITY_BY_PERSON };
export const CapacityByPersonSearch: Story = { args: personSearch };
export const CapacityByPersonSearchLight: Story = { args: personSearch, ...light };

/** A capacity screen with a tag on two cards of You (1204, 1215), the three of theirs in one sprint, so the last is
 * behind "+N more"; with `folded`, those people's sections start folded (By person). */
const tagged = (messages: PlannerHostMessage[], folded: string[] = []): PlannerHostMessage[] => {
  const model = planModelOf(messages);
  const items = model.plan.items.map((item) => ({
    ...item,
    ...([1204, 1215].includes(item.id) ? { tags: ["api"] } : {}),
    ...([1204, 1207, 1215].includes(item.id)
      ? { iterationPath: "Project\\Sprint 42", assignee: { key: "you", name: "You" } }
      : {}),
  }));
  return messages.map((m) =>
    m.type === "model"
      ? planModelMessage({
          ...model,
          plan: { ...model.plan, items },
          ...(folded.length ? { options: { ...model.options!, foldedPeople: folded } } : {}),
        })
      : m,
  );
};
const byTag = (values: string[], text = "") => ({
  text,
  filters: [{ property: "tags" as const, values }],
});

/** A filter on the Capacity planner (062): the cards with the tag are lit, one of them behind a lit "+N more" row,
 * which stays closed; the bar says what is filtered. */
const capacityFiltered = {
  ...capacitySearch,
  messages: tagged(CAPACITY_BY_TEAM_TASK_HOURS),
  find: byTag(["api"]),
  findCurrent: "",
};
export const CapacityByTeamFiltered: Story = { args: capacityFiltered };
export const CapacityByTeamFilteredLight: Story = { args: capacityFiltered, ...light };

/** By person, filtered, with the person who holds the matches folded: the section stays lit and nothing opens. */
const personFiltered = { ...capacityFiltered, messages: tagged(CAPACITY_BY_PERSON, ["you"]) };
export const CapacityByPersonFiltered: Story = { args: personFiltered };
export const CapacityByPersonFilteredLight: Story = { args: personFiltered, ...light };

/** Filters and text add up: the text opens what hides its match. */
const filteredSearch = { ...capacityFiltered, find: byTag(["api"], "usage") };
export const CapacityFilteredSearch: Story = { args: filteredSearch };
export const CapacityFilteredSearchLight: Story = { args: filteredSearch, ...light };

/** Nothing matches: the bar says so and everything fades, still saying what is filtered. */
const filteredNoMatch = { ...capacityFiltered, find: byTag(["gone"]) };
export const CapacityFilteredNoMatch: Story = { args: filteredNoMatch };
export const CapacityFilteredNoMatchLight: Story = { args: filteredNoMatch, ...light };

/** Locked: "Edit plan", the usual footer, no dates button. */
export const ReleaseLocked: Story = { args: { messages: RELEASE_DATES, width: 700 } };
export const ReleaseLockedLight: Story = { ...ReleaseLocked, ...light };

/** Editing: the amber footer, "Done", "N dates to sync" and the minutes in the footer. */
export const ReleaseEditing: Story = {
  args: { messages: [...RELEASE_DATES, UNLOCKED], width: 700 },
};
export const ReleaseEditingLight: Story = { ...ReleaseEditing, ...light };

const RELEASE_DIALOG: PlannerHostMessage[] = [
  ...RELEASE_DATES,
  UNLOCKED,
  { type: "releaseDialog", dialog: FEATURE },
];

/** "Move to another release…" (041): the target picked, the part suggested. */
export const MoveToRelease: Story = {
  args: { messages: RELEASE_DIALOG, width: 700 },
  play: async () => {
    const wait = () => new Promise((r) => setTimeout(r, 300));
    await wait();
    document.querySelector<HTMLElement>('[role="combobox"]')?.click();
    await wait();
    [...document.querySelectorAll<HTMLElement>("[cmdk-item]")]
      .find((row) => row.textContent?.startsWith("Release 2"))
      ?.click();
    await wait();
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "releaseParts", target: TARGET, candidates: CANDIDATES },
      }),
    );
  },
};
export const MoveToReleaseLight: Story = { ...MoveToRelease, ...light };

/** "Split into another release…" (041): the target picked, two PBIs ticked. */
export const SplitToRelease: Story = {
  args: {
    messages: [...RELEASE_DATES, UNLOCKED, { type: "releaseDialog", dialog: SPLIT }],
    width: 700,
  },
  play: async () => {
    const wait = () => new Promise((r) => setTimeout(r, 300));
    await wait();
    document.querySelector<HTMLElement>('[role="combobox"]')?.click();
    await wait();
    [...document.querySelectorAll<HTMLElement>("[cmdk-item]")]
      .find((row) => row.textContent?.startsWith("Release 2"))
      ?.click();
    await wait();
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "releaseParts", target: TARGET, candidates: EPIC_PART },
      }),
    );
    await wait();
    for (const id of [1072, 1073]) {
      document.querySelector<HTMLElement>(`[role="checkbox"][aria-label^="#${id} "]`)?.click();
      await wait();
    }
  },
};
export const SplitToReleaseLight: Story = { ...SplitToRelease, ...light };

/** While a move writes: the footer counts it and can stop it. */
export const MovingToRelease: Story = {
  args: {
    messages: [
      ...RELEASE_DATES,
      UNLOCKED,
      { type: "pending", ids: [104, 105] },
      { type: "writeProgress", group: "g1", done: 7, total: 19, what: "move" },
    ],
    width: 700,
  },
};
export const MovingToReleaseLight: Story = { ...MovingToRelease, ...light };

const CAPACITY_CHANGES: PlannerHostMessage[] = [...CAPACITY_BY_TEAM_TASK_HOURS, CHANGES];

export const CapacityLocked: Story = {
  args: { messages: CAPACITY_CHANGES, width: 700, height: 760, view: "capacity" },
};
export const CapacityLockedLight: Story = { ...CapacityLocked, ...light };
export const CapacityEditing: Story = {
  args: { ...CapacityLocked.args, messages: [...CAPACITY_CHANGES, UNLOCKED] },
};
export const CapacityEditingLight: Story = { ...CapacityEditing, ...light };

// A drag on a locked plan (059/FR-011) and a move written without a dialog (059/FR-013).
export const ReleaseLockedHint: Story = {
  args: { ...ReleaseLocked.args, unfold: true, lockedDrag: true },
};
export const ReleaseLockedHintLight: Story = { ...ReleaseLockedHint, ...light };
export const CapacityLockedHint: Story = {
  args: { ...CapacityLocked.args, lockedDrag: true },
};
export const CapacityLockedHintLight: Story = { ...CapacityLockedHint, ...light };

const MOVED: PlannerHostMessage = { type: "moved", group: "g0", id: 105, sprint: "Sprint 3" };
export const ReleaseMoved: Story = {
  args: { messages: [...RELEASE_DATES, UNLOCKED, MOVED], width: 700, unfold: true, stay: true },
};
export const ReleaseMovedLight: Story = { ...ReleaseMoved, ...light };
export const CapacityMoved: Story = {
  args: {
    ...CapacityEditing.args,
    messages: [...CAPACITY_CHANGES, UNLOCKED, { ...MOVED, id: 1211, sprint: "Sprint 43" }],
    stay: true,
  },
};
export const CapacityMovedLight: Story = { ...CapacityMoved, ...light };

// The Members capacity view (045), in the Capacity planner's panel with its header and switch.
const MEMBERS = CAPACITY_BY_TEAM_TASK_HOURS.map((m) =>
  "people" in m && m.people ? { ...m, people: [...m.people, { key: "u5", name: "User 5" }] } : m,
) as PlannerHostMessage[];
const SHARED: PlannerHostMessage = { type: "sharedData", ...SHARED_DATA };

/** Members capacity: sprint rulers, hours with proposals for several people, days off. */
export const MembersOverview: Story = {
  args: {
    messages: [...MEMBERS, SHARED],
    width: 920,
    height: 760,
    view: "capacity",
    members: true,
  },
};

/** Compact rows: a person's day bars are 36 px, a folded person is one line. */
export const MembersCompact: Story = {
  args: { ...MembersOverview.args, compact: true },
};

/** The capacities are being read. */
export const MembersReading: Story = {
  args: { messages: MEMBERS, width: 740, height: 360, view: "capacity", members: true },
};

/** The release has sprints but nobody to plan. */
export const MembersEmpty: Story = {
  args: {
    messages: [...MEMBERS, { type: "sharedData", ...SHARED_DATA, capacities: [], members: {} }],
    width: 740,
    height: 360,
    view: "capacity",
    members: true,
  },
};

/** The read failed: the error and Retry, nothing changed. */
export const MembersReadError: Story = {
  args: {
    messages: [
      ...MEMBERS,
      { type: "error", message: "Team B · Iteration 14: 503. Nothing was changed." },
    ],
    width: 740,
    height: 360,
    view: "capacity",
    members: true,
  },
};

// The generated large model (056/FR-001, FR-016): 5 teams, 30 people, 5,000 items; 700 px, a panel's minimum.
const LARGE = largeCapacityFixture();
const largeScreen = (grouping?: "person"): PlannerHostMessage[] => [
  { type: "loading", loading: false },
  grouping
    ? {
        ...LARGE.plan,
        model: { ...LARGE.plan.model, options: { ...LARGE.plan.model.options, grouping } },
      }
    : LARGE.plan,
  LARGE.capacity,
];

/** The large model, By team. */
export const LargeByTeam: Story = {
  args: { messages: largeScreen(), width: 700, height: 760, view: "capacity" },
};

/** The large model, By person. */
export const LargeByPerson: Story = {
  args: { messages: largeScreen("person"), width: 700, height: 760, view: "capacity" },
};

/** The large model, Members capacity. */
export const LargeMembers: Story = {
  args: {
    messages: [...largeScreen(), { type: "sharedData", ...LARGE.shared }],
    width: 700,
    height: 760,
    view: "capacity",
    members: true,
  },
};

/** Searching (042): the matches and what contains them keep their look, the rest fades. */
export const FindMatches: Story = {
  args: { messages: ONE_CADENCE, width: 1100, find: { text: "saved", filters: [] } },
};
export const FindMatchesLight: Story = { ...FindMatches, ...light };

/** A current match: the ring, "n of N" in the box. */
export const FindCurrentMatch: Story = {
  args: { ...FindMatches.args, messages: ONE_CADENCE, width: 1100, findCurrent: "item:103" },
};
export const FindCurrentMatchLight: Story = { ...FindCurrentMatch, ...light };

/** "Show in Release planner" on a Feature (042/FR-014): lit alone, the current match, with its "#id" chip. */
export const ShowFeatureAlone: Story = {
  args: { messages: [...ONE_CADENCE, { type: "focus", id: 101, chain: false }], width: 700 },
};
export const ShowFeatureAloneLight: Story = { ...ShowFeatureAlone, ...light };

/** A badge ticked: what has it is lit. A filter opens nothing, so the Epics and Features are opened here. */
export const FindBadgeTicked: Story = {
  args: {
    messages: ONE_CADENCE,
    width: 1100,
    opened: [100, 101, 200, 201],
    find: { text: "", filters: [{ property: "badges", values: ["late"] }] },
  },
};
export const FindBadgeTickedLight: Story = { ...FindBadgeTicked, ...light };

/** Nothing matches: the bar says so and everything fades. */
export const FindNoMatch: Story = {
  args: {
    messages: ONE_CADENCE,
    width: 700,
    opened: [100, 101, 200, 201],
    find: { text: "qqqq", filters: [] },
  },
};
export const FindNoMatchLight: Story = { ...FindNoMatch, ...light };

/** "No sprint" ticked, compact: the chip is the current match, its line stays lit. */
export const FindNoSprint: Story = {
  args: {
    messages: RELEASE_LONG,
    width: 700,
    height: 900,
    compact: true,
    opened: [100, 101, 200, 201],
    find: { text: "", filters: [{ property: "badges", values: ["noSprint"] }] },
    findCurrent: "item:208",
  },
};
export const FindNoSprintLight: Story = { ...FindNoSprint, ...light };

/** Team A's second Feature is finished: the search opens the lane's finished group, whose link stays lit. */
const FINISHED: PlannerHostMessage[] = [
  { type: "loading", loading: false },
  planModelMessage({
    ...planModelOf(ONE_CADENCE),
    plan: {
      ...planModelOf(ONE_CADENCE).plan,
      items: planModelOf(ONE_CADENCE).plan.items.map((item) =>
        item.id === 102 || item.id === 106
          ? { ...item, category: "Completed" as const, tone: "done" as const, badges: [] }
          : item,
      ),
    },
  }),
];
export const FindFinished: Story = {
  args: { messages: FINISHED, width: 1100, find: { text: "106", filters: [] } },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-id="106"][data-lit]')).not.toBeNull(),
    );
    await expect(canvasElement.querySelector('[data-flip="done|Team A"][data-lit]')).not.toBeNull();
  },
};
export const FindFinishedLight: Story = { ...FindFinished, ...light };

/** 104 waits for 206, planned later (wrong order); 106 and 205 wait for it. */
const CHAINED = withLinks(ONE_CADENCE, [
  [206, 104],
  [104, 106],
  [104, 205],
]);
/** The chain of #104 (042): the chip, its direct links lit, only its arrows at full strength. */
export const ChainShown: Story = {
  args: {
    messages: CHAINED,
    width: 700,
    opened: [100, 101],
    find: { text: "", filters: [], focus: { id: 104, chain: true } },
    findCurrent: "item:104",
  },
};
export const ChainShownLight: Story = { ...ChainShown, ...light };

/** The chain narrowed by text: its items that match stay lit. */
export const ChainNarrowedByText: Story = {
  args: {
    ...ChainShown.args,
    messages: CHAINED,
    width: 700,
    find: { text: "tokenise", filters: [], focus: { id: 104, chain: true } },
    findCurrent: "item:106",
  },
};
export const ChainNarrowedByTextLight: Story = { ...ChainNarrowedByText, ...light };

/** The one-cadence plan with the values the filters look at (062): state, tags and assignee. */
const WITH_VALUES: PlannerHostMessage[] = (() => {
  const model = planModelOf(ONE_CADENCE);
  const states = { Proposed: "New", InProgress: "Committed", Completed: "Done" } as const;
  const tags = ["billing", "api", "web", "api", "web"];
  const items = model.plan.items.map((item) => ({
    ...item,
    ...(item.category === "Unknown" ? {} : { state: states[item.category] }),
    ...(item.level === "requirement" || item.level === "bug"
      ? { tags: [tags[(item.id % 100) - 3]!], assignee: { key: "u2", name: "User 2" } }
      : {}),
  }));
  return [
    ONE_CADENCE[0]!,
    planModelMessage({ ...model, plan: { ...model.plan, items } } as typeof model),
  ];
})();

const filtered = (
  filters: FindState["filters"],
  { text = "", opened = [100, 101, 200, 201] }: { text?: string; opened?: number[] } = {},
) => ({
  messages: WITH_VALUES,
  width: 700,
  height: 780,
  opened,
  find: { text, filters },
});
const BY_TAGS: FindState["filters"] = [{ property: "tags", values: ["api", "web"] }];

/** Filtered by two properties (062): what is filtered and the count in the bar. */
export const FilterApplied: Story = {
  args: filtered([...BY_TAGS, { property: "effort", values: [], from: 1, to: 3 }]),
};
export const FilterAppliedLight: Story = { ...FilterApplied, ...light };

export const FilterWithText: Story = { args: filtered(BY_TAGS, { text: "card" }) };
export const FilterWithTextLight: Story = { ...FilterWithText, ...light };

/** A filter opens nothing: the folded Epics that hold a match stay lit. */
export const FilterFolded: Story = {
  args: filtered([{ property: "tags", values: ["billing"] }], { opened: [] }),
};
export const FilterFoldedLight: Story = { ...FilterFolded, ...light };

/** A ticked value no item has any more: everything fades, the bar still says what is filtered and says "no match". */
export const FilterNoMatch: Story = {
  args: filtered([{ property: "tags", values: ["checkout"] }]),
};
export const FilterNoMatchLight: Story = { ...FilterNoMatch, ...light };

export const FilterListOpen: Story = {
  args: filtered(BY_TAGS),
  play: async ({ canvasElement }) => {
    const button = await waitFor(async () => {
      const found = canvasElement.querySelector<HTMLButtonElement>('[aria-label="Choose filters"]');
      await expect(found?.disabled).toBe(false);
      return found!;
    });
    await userEvent.click(button);
    const row = await waitFor(async () => {
      const found = document.querySelector<HTMLElement>('[data-property="tags"]');
      await expect(found).not.toBeNull();
      return found!;
    });
    await userEvent.click(row);
    await waitFor(() => expect(document.querySelector('[role="checkbox"]')).not.toBeNull());
  },
};
export const FilterListOpenLight: Story = { ...FilterListOpen, ...light };

// Suggestions (043), at the planner's 700 px: the sidebar beside the board.
const suggestions = [...LINKED, SUGGESTIONS];
const find = (root: HTMLElement, selector: string) =>
  waitFor(async () => {
    const found = root.querySelector<HTMLButtonElement>(selector);
    await expect(found).toBeEnabled();
    return found as HTMLButtonElement;
  });
const openSuggestions = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  (await find(canvasElement, 'button[data-tool="suggestions"]')).click();
  await find(canvasElement, 'article[aria-label="Suggestion 1"] button');
};
const pickSuggestion = async (context: { canvasElement: HTMLElement }) => {
  await openSuggestions(context);
  (await find(context.canvasElement, 'article[aria-label="Suggestion 1"] button')).click();
  await find(context.canvasElement, '[role="radio"]');
  // The page's first pick.
  window.dispatchEvent(new MessageEvent("message", { data: suggestionAnswer(1) }));
  await waitFor(() => expect(context.canvasElement.querySelector("[data-preview]")).not.toBeNull());
};

/** The sidebar open: the cards, and the pins on the board, which narrows. */
export const SuggestionsOpen: Story = {
  args: { width: 700, messages: [...suggestions, UNLOCKED] },
  play: async (context) => {
    await openSuggestions(context);
    // Where the light bulb of the two folded suggestions is.
    context.canvasElement.querySelector(".pl-scroll")?.scrollTo({ left: 650 });
  },
};
export const SuggestionsOpenLight: Story = { ...SuggestionsOpen, ...light };

/** An option picked while editing: its writes on the card, the board as it would be and Apply. */
export const SuggestionSelected: Story = {
  args: { width: 700, messages: [...suggestions, UNLOCKED] },
  play: pickSuggestion,
};
export const SuggestionSelectedLight: Story = { ...SuggestionSelected, ...light };

/** The same while locked: the preview shows and Apply is off. */
export const SuggestionLocked: Story = {
  args: { width: 700, messages: suggestions },
  play: pickSuggestion,
};
export const SuggestionLockedLight: Story = { ...SuggestionLocked, ...light };

/** A card that moves is drawn twice: faded in its place, which the next one does not take, and at the new one. */
export const SuggestionMovedCard: Story = {
  args: {
    width: 1100,
    messages: [...SIX_ITEMS, SIX_SUGGESTIONS, UNLOCKED],
    opened: [400, 401],
  },
  play: async (context) => {
    await openSuggestions(context);
    const root = context.canvasElement;
    (await find(root, 'article[aria-label="Suggestion 1"] button')).click();
    await find(root, '[role="radio"]');
    window.dispatchEvent(new MessageEvent("message", { data: sixAnswer(1) }));
    await waitFor(() => expect(root.querySelector('[data-ghost="404"]')).not.toBeNull());
  },
};
export const SuggestionMovedCardLight: Story = { ...SuggestionMovedCard, ...light };

const capacityCards = [...LINKED, CAPACITY_SUGGESTIONS, UNLOCKED];

/** Giving an item to someone with room (043/FR-005, FR-013): both loads on the card, the board as it would be. */
export const SuggestionAssign: Story = {
  args: { width: 700, messages: capacityCards },
  play: async (context) => {
    await openSuggestions(context);
    const root = context.canvasElement;
    (await find(root, 'article[aria-label="Suggestion 1"] button')).click();
    await waitFor(() => expect(root.querySelectorAll('[role="radio"]')).toHaveLength(2));
    root.querySelectorAll<HTMLElement>('[role="radio"]')[1]?.click();
    // The page's second pick.
    window.dispatchEvent(new MessageEvent("message", { data: assignAnswer(2) }));
    await waitFor(() => expect(root.querySelector("[data-preview]")).not.toBeNull());
  },
};
export const SuggestionAssignLight: Story = { ...SuggestionAssign, ...light };

/** A person over capacity with nothing that can move: why, and only Dismiss. */
export const SuggestionNoOption: Story = {
  args: { width: 700, messages: capacityCards },
  play: async (context) => {
    await openSuggestions(context);
    (await find(context.canvasElement, 'article[aria-label="Suggestion 2"] button')).click();
  },
};
export const SuggestionNoOptionLight: Story = { ...SuggestionNoOption, ...light };

/** Capacity could not be read: the other kinds show, with one line. */
export const SuggestionsCapacityUnread: Story = {
  args: {
    width: 700,
    messages: [...LINKED, { ...SUGGESTIONS, unread: ["capacity"] }, UNLOCKED],
  },
  play: openSuggestions,
};
export const SuggestionsCapacityUnreadLight: Story = { ...SuggestionsCapacityUnread, ...light };

const parentCards = [...LINKED, PARENT_SUGGESTIONS, UNLOCKED];

/** Picks the Parent card `n` and answers its first option, when it has one. */
const pickParent =
  (n: 1 | 2 | 3) =>
  async (context: { canvasElement: HTMLElement }): Promise<void> => {
    await openSuggestions(context);
    const root = context.canvasElement;
    const card = `article[aria-label="Suggestion ${String(n)}"]`;
    (await find(root, `${card} button`)).click();
    if (n === 3) return;
    await waitFor(() => expect(root.querySelector('[role="radio"]')).not.toBeNull());
    // The page's first pick.
    window.dispatchEvent(new MessageEvent("message", { data: parentAnswer(n === 1 ? 0 : 1, 1) }));
    await waitFor(() => expect(root.querySelector("[data-preview]")).not.toBeNull());
  };

/** Children in an area no planner team owns (043/FR-006): one option, its writes on the card. */
export const SuggestionParentArea: Story = {
  args: { width: 700, messages: parentCards },
  play: pickParent(1),
};
export const SuggestionParentAreaLight: Story = { ...SuggestionParentArea, ...light };

/** A Feature in another release (043/FR-007): both options, the started child in amber. */
export const SuggestionParentRelease: Story = {
  args: { width: 700, messages: parentCards },
  play: pickParent(2),
};
export const SuggestionParentReleaseLight: Story = { ...SuggestionParentRelease, ...light };

/** A Feature whose Epic is in another release (043/FR-008): no Apply, the move dialog instead. */
export const SuggestionParentFeature: Story = {
  args: { width: 700, messages: parentCards },
  play: async (context) => {
    await pickParent(3)(context);
    await find(context.canvasElement, 'article[aria-label="Suggestion 3"] button');
    await waitFor(() =>
      expect(context.canvasElement.textContent).toContain("Move to another release…"),
    );
  },
};
export const SuggestionParentFeatureLight: Story = { ...SuggestionParentFeature, ...light };

/** The children could not be read: the other kinds show, with one line. */
export const SuggestionsParentUnread: Story = {
  args: {
    width: 700,
    messages: [...LINKED, { ...SUGGESTIONS, unread: ["parent"] }, UNLOCKED],
  },
  play: openSuggestions,
};
export const SuggestionsParentUnreadLight: Story = { ...SuggestionsParentUnread, ...light };

/** Features that end too late (043/FR-009): "Open Split…" on one card, only Dismiss on the other. */
export const SuggestionFit: Story = {
  args: { width: 700, messages: [...FIT_PLAN, FIT_SUGGESTIONS, UNLOCKED] },
  play: async (context) => {
    await openSuggestions(context);
    const root = context.canvasElement;
    (await find(root, 'article[aria-label="Suggestion 1"] button')).click();
    await waitFor(() => expect(root.textContent).toContain("Open Split…"));
  },
};
export const SuggestionFitLight: Story = { ...SuggestionFit, ...light };
