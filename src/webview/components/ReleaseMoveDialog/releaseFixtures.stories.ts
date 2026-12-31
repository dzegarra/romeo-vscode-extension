// The data of the move dialog's stories and tests (041), generic: a Feature and an Epic, and the targets.
import { parseDay } from "../../../core/planner/dates.ts";
import type { FamilyItem, PartCandidate, Work } from "../../../core/planner/releaseFamily.ts";
import type { ReleaseDates, ReleaseFamily } from "../../../core/planner/releaseMove.ts";
import type { TargetRow } from "../../../core/planner/releaseTargets.ts";
import type { ReleaseDialogData } from "../../plannerProtocol.ts";
import type { TypeInfo } from "../types.ts";

const day = (iso: string): number => parseDay(iso)!;
const AREA = "Shop\\Web";
export const TARGET = "Shop\\Release 2";
export const UNDATED = "Shop\\Release 3";

const TYPES: Record<string, TypeInfo> = {
  Epic: { name: "Epic", color: "#ff7b00", icon: "icon_crown" },
  Feature: { name: "Feature", color: "#a06cd5", icon: "icon_trophy" },
  "Product Backlog Item": { name: "Product Backlog Item", color: "#009ccc", icon: "icon_list" },
  Bug: { name: "Bug", color: "#cc293d", icon: "icon_insect" },
};
export const typeOf = (name: string): TypeInfo => TYPES[name]!;

const row = (path: string, dates?: [string, string], more: Partial<TargetRow> = {}): TargetRow => ({
  path,
  name: path.split("\\").at(-1)!,
  depth: path.split("\\").length - 1,
  ...(dates ? { start: day(dates[0]), end: day(dates[1]) } : {}),
  past: false,
  pickable: true,
  ...more,
});

export const TARGETS: TargetRow[] = [
  row("Shop", undefined, { pickable: false }),
  row("Shop\\Release 0", ["2025-11-03", "2025-12-26"], { past: true }),
  row(TARGET, ["2026-05-04", "2026-06-26"]),
  row(`${TARGET}\\Sprint 9`, ["2026-05-04", "2026-05-15"]),
  row(`${TARGET}\\Sprint 10`, ["2026-05-18", "2026-05-29"]),
  row(`${TARGET}\\Sprint 11`, ["2026-06-01", "2026-06-12"]),
  row(`${TARGET}\\Sprint 12`, ["2026-06-15", "2026-06-26"]),
  row(UNDATED),
  row("Shop\\Backlog"),
];

/** A date range over a project with sprints alone: the sprints of the range are left out. */
export const RANGE_TARGETS: TargetRow[] = [
  row("Shop", undefined, { pickable: false }),
  row("Shop\\Sprint 1", ["2026-01-05", "2026-01-16"], { past: true }),
  row("Shop\\Sprint 2", ["2026-01-19", "2026-01-30"], { past: true }),
  row("Shop\\Sprint 7", ["2026-04-06", "2026-04-17"]),
  row("Shop\\Sprint 8", ["2026-04-20", "2026-05-01"]),
  row("Shop\\Sprint 9", ["2026-05-04", "2026-05-15"]),
];

const item = (
  id: number,
  type: string,
  level: FamilyItem["level"],
  title: string,
  parentId?: number,
  work: Work = "unstarted",
  more: Partial<FamilyItem> = {},
): FamilyItem => ({
  id,
  type,
  level,
  title,
  state: work === "started" ? "Active" : work === "finished" ? "Done" : "New",
  work,
  iteration: "Shop\\Release 1",
  inRelease: true,
  teamValue: AREA,
  ...(parentId === undefined ? {} : { parentId }),
  related: [],
  ...more,
});

const epic = item(1042, "Epic", "group", "Checkout", undefined, "started", { related: [1210] });
const cards = item(1061, "Feature", "card", "Saved cards", 1042);
const pbi = (id: number, title: string, parent: number, work: Work = "unstarted") =>
  item(id, "Product Backlog Item", "requirement", title, parent, work);
const tasks = (from: number, count: number, parent: number) =>
  Array.from({ length: count }, (_, i) =>
    item(from + i, "Task", "task", `Task ${String(i + 1)}`, parent),
  );
const bug = item(1070, "Bug", "bug", "Total is not updated", 1061);
const cardForm = item(1066, "Product Backlog Item", "requirement", "Card form", 1061, "finished", {
  iteration: "Shop\\Release 1\\Sprint 4",
});

const PBIS = [
  pbi(1064, "Save a card", 1061),
  pbi(1065, "Remove a card", 1061),
  pbi(1067, "Choose a default card", 1061),
  pbi(1068, "Show expired cards", 1061),
];

const LEVELS = { group: "Epics", card: "Features", requirement: "PBIs", task: "Tasks" };

/** The dates of the Feature (cleared) and of its Epic, whose other work ends on 27 March. */
const DATES: ReleaseDates = {
  start: "Start",
  target: "Target",
  types: ["Epic", "Feature"],
  range: { start: day("2026-02-02"), end: day("2026-04-30") },
  teams: [],
  sprints: [],
  items: [
    {
      id: 1042,
      type: "Epic",
      level: "group",
      childIds: [1061, 1062],
      start: "2026-02-02T00:00:00Z",
      target: "2026-04-10T00:00:00Z",
    },
    {
      id: 1061,
      type: "Feature",
      level: "card",
      parentId: 1042,
      start: "2026-03-02T00:00:00Z",
      target: "2026-04-10T00:00:00Z",
    },
    { id: 1062, type: "Feature", level: "card", parentId: 1042, childIds: [1072] },
    {
      id: 1072,
      type: "Product Backlog Item",
      level: "requirement",
      parentId: 1062,
      from: day("2026-02-02"),
      to: day("2026-03-28"),
    },
  ],
};

const family = (more: Partial<ReleaseFamily>): ReleaseFamily => ({
  rootId: 1061,
  releaseName: "Release 1",
  levelNames: LEVELS,
  items: [epic, cards, ...PBIS, bug, ...tasks(1100, 6, 1064), cardForm],
  waiting: [],
  dates: DATES,
  ...more,
});

const dialog = (more: Partial<ReleaseFamily> = {}, changed = false): ReleaseDialogData => ({
  mode: "move",
  family: family(more),
  targets: TARGETS,
  ...(changed ? { changed: true as const } : {}),
});

const candidate = (id: number, type: string, title: string, finished = false): PartCandidate => ({
  id,
  type,
  title,
  teamValue: AREA,
  finished,
});

export const CANDIDATES: PartCandidate[] = [candidate(1210, "Epic", "Checkout")];

export const FEATURE = dialog();

export const EPIC = dialog({
  rootId: 1042,
  dates: undefined,
  items: [
    { ...epic, related: [] },
    cards,
    ...PBIS,
    bug,
    item(1062, "Feature", "card", "Address book", 1042, "started"),
    pbi(1071, "Add an address", 1062, "started"),
    pbi(1072, "Edit an address", 1062),
    pbi(1073, "Delete an address", 1062),
    item(1063, "Feature", "card", "Guest checkout", 1042, "finished"),
    ...tasks(1100, 9, 1064),
  ],
});

const WAITING_ITEMS = [...PBIS, bug, ...tasks(1100, 6, 1064)];

export const RED = dialog({
  items: [epic, cards, ...WAITING_ITEMS],
  waiting: [
    {
      id: 1080,
      title: "Refund report",
      sprint: "Sprint 4",
      from: day("2026-03-30"),
      to: day("2026-04-11"),
      predecessorIds: [1064],
    },
    {
      id: 1081,
      title: "Receipts",
      sprint: "Sprint 5",
      from: day("2026-04-13"),
      to: day("2026-04-25"),
      predecessorIds: [1065],
    },
  ],
});

export const UNKNOWN_ORDER = dialog({
  items: [epic, cards, ...WAITING_ITEMS],
  waiting: [{ id: 1080, title: "Refund report", predecessorIds: [1064] }],
});

export const CHANGED = dialog(
  { items: [epic, cards, ...PBIS.slice(0, 3), bug, ...tasks(1100, 5, 1064), cardForm] },
  true,
);

export const NOTHING = dialog({
  items: [
    epic,
    cards,
    pbi(1064, "Save a card", 1061, "started"),
    pbi(1065, "Remove a card", 1061, "finished"),
    cardForm,
  ],
});

export const UNREADABLE = dialog({ unreadable: [1067, 1068] });
