// The data of the split dialog's stories and tests (041), generic: one Feature under its Epic.
import { parseDay } from "../../../core/planner/dates.ts";
import type { FamilyItem, PartCandidate, Work } from "../../../core/planner/releaseFamily.ts";
import type { ReleaseFamily } from "../../../core/planner/releaseMove.ts";
import type { ReleaseDialogData } from "../../plannerProtocol.ts";
import { TARGETS } from "../ReleaseMoveDialog/releaseFixtures.stories.ts";

const day = (iso: string): number => parseDay(iso)!;
const AREA = "Shop\\Web";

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
const feature = item(1062, "Feature", "card", "Address book", 1042, "started");
const pbi = (id: number, title: string, work: Work = "unstarted", more?: Partial<FamilyItem>) =>
  item(id, "Product Backlog Item", "requirement", title, 1062, work, more);
const task = (id: number, parent: number) => item(id, "Task", "task", "Task", parent);

const add = pbi(1072, "Add an address");
const imports = pbi(1073, "Import addresses", "unstarted", { state: "Approved" });
const bug = item(1074, "Bug", "bug", "Postcode is not checked", 1062);
const REST = [
  pbi(1071, "List of addresses", "started"),
  pbi(1070, "Default address", "finished"),
  task(1200, 1072),
  task(1201, 1072),
  task(1202, 1073),
];

const family = (more: Partial<ReleaseFamily> = {}): ReleaseFamily => ({
  rootId: 1062,
  releaseName: "Release 1",
  levelNames: { group: "Epics", card: "Features", requirement: "PBIs", task: "Tasks" },
  items: [epic, feature, add, imports, bug, ...REST],
  waiting: [],
  ...more,
});

const dialog = (more: Partial<ReleaseFamily> = {}, changed = false): ReleaseDialogData => ({
  mode: "split",
  family: family(more),
  targets: TARGETS,
  ...(changed ? { changed: true as const } : {}),
});

const candidate = (id: number, type: string, title: string): PartCandidate => ({
  id,
  type,
  title,
  teamValue: AREA,
  finished: false,
});

/** The Epic has a part, the Feature has none. */
export const EPIC_PART: PartCandidate[] = [candidate(1210, "Epic", "Checkout")];
/** The Feature was split before. */
export const BOTH_PARTS: PartCandidate[] = [
  ...EPIC_PART,
  candidate(1310, "Feature", "Address book"),
];

export const SPLIT = dialog();

export const SPLIT_BEFORE = dialog({
  items: [epic, { ...feature, related: [1310] }, add, imports, bug, ...REST],
});

export const SPLIT_RED = dialog({
  waiting: [
    {
      id: 1074,
      title: "Postcode is not checked",
      sprint: "Sprint 4",
      from: day("2026-03-30"),
      to: day("2026-04-11"),
      predecessorIds: [1072],
    },
  ],
});

export const SPLIT_CHANGED = dialog(
  { items: [epic, feature, add, { ...imports, state: "Active", work: "started" }, bug, ...REST] },
  true,
);

export const SPLIT_NOTHING = dialog({ items: [epic, feature, ...REST] });

export const SPLIT_UNREADABLE = dialog({ unreadable: [1075] });
