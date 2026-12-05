// The contract between the extension host and the Release planner's page (032, plan "Data" and
// "Messages"). Self-contained: the page cannot import vscode, and the model is plain data. The host
// validates every page message.

/** A calendar day as a whole number (days since an epoch fixed by the host). */
export type Day = number;

export type Release = { kind: "node"; path: string } | { kind: "range"; start: Day; end: Day };

export type TeamSprint = {
  team: string;
  path: string;
  name: string;
  start: Day;
  end: Day;
  projected?: true;
};

export type CadenceSprint = { name: string; start: Day; end: Day; projected?: true };

/** Teams with the same sprint dates share a cadence (names merged per 022). */
export type Cadence = { key: string; teams: string[]; sprints: CadenceSprint[] };

export type Level = { id: string; name: string; rank: number; types: string[] };

/** `portfolio`: the levels above the requirement level, for Options > Levels. */
export type Levels = { requirement: Level; card?: Level; group?: Level; portfolio: Level[] };

/** From the state category: Proposed, InProgress, Resolved and Completed. */
export type PlanTone = "new" | "committed" | "done";

export type PlanBadgeName = "late" | "same" | "sprint";

export type PlanItem = {
  id: number;
  rev: number;
  level: "group" | "card" | "requirement" | "bug";
  lane?: string;
  span?: [Day, Day];
  iterationPath: string;
  tone: PlanTone;
  effort?: number;
  parentId?: number;
  badges: PlanBadgeName[];
};

export type DropTarget = { lane: string; sprint?: TeamSprint; refused?: string };

export type ChangeLine = { id: number; field: string; old: string; new: string; rev: number };

export type ChangeGroup = {
  id: string;
  at: number;
  title: string;
  lines: ChangeLine[];
  state: "applied" | "partly" | "undone";
  error?: string;
};

/** The options panel choices (kept, PLANNER-185), by closed name. */
export type PlannerOption =
  | { name: "levels"; value: { cardId: string; groupId: string | null } }
  | { name: "colourByEpic"; value: boolean }
  | { name: "hideTitlePrefixes"; value: boolean }
  | { name: "refreshOnReturn"; value: boolean };

export type PlannerOptionName = PlannerOption["name"];

export type PlanSnapshot = {
  release?: Release;
  levels: Levels;
  cadences: Cadence[];
  items: PlanItem[];
};

/** Host → page. */
export type PlannerHostMessage =
  | { type: "plan"; plan: PlanSnapshot }
  | { type: "loading"; loading: boolean }
  | { type: "pending"; ids: number[] }
  | { type: "writeProgress"; group: string; done: number; total: number }
  | { type: "changes"; groups: ChangeGroup[] }
  | { type: "lockState"; locked: boolean; remainingMinutes?: number }
  | { type: "error"; message: string };

/** Page → host. */
export type PlannerMessage =
  | { type: "ready" }
  | { type: "chooseRelease" }
  | { type: "refresh" }
  | { type: "setOptions"; options: PlannerOption[] }
  | { type: "lock" }
  | { type: "unlock" }
  | { type: "drop"; id: number; lane: string; day: Day }
  | { type: "confirmMove" }
  | { type: "cancelMove" }
  | { type: "undo"; group: string }
  | { type: "setEpicColour"; id: number; colour: string }
  | { type: "openItem"; id: number };

/** Ids and keys are at most this long; lists at most `MAX_LIST` long. */
export const MAX_ID = 64;
export const MAX_LIST = 200;
const MAX_COLOUR = 32;
const MAX_DAY = 1_000_000;

const isKey = (v: unknown): v is string => typeof v === "string" && v !== "" && v.length <= MAX_ID;
const isId = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;
const isDay = (v: unknown): v is Day =>
  typeof v === "number" && Number.isInteger(v) && v >= -MAX_DAY && v <= MAX_DAY;

function parseOption(raw: unknown): PlannerOption | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const o = raw as Record<string, unknown>;
  const v = o["value"];
  switch (o["name"]) {
    case "levels": {
      if (typeof v !== "object" || v === null) return undefined;
      const l = v as Record<string, unknown>;
      const groupId = l["groupId"];
      return isKey(l["cardId"]) && (groupId === null || isKey(groupId))
        ? { name: "levels", value: { cardId: l["cardId"], groupId } }
        : undefined;
    }
    case "colourByEpic":
    case "hideTitlePrefixes":
    case "refreshOnReturn":
      return typeof v === "boolean" ? { name: o["name"], value: v } : undefined;
    default:
      return undefined;
  }
}

/** The message as the contract defines it, or `undefined` for anything else. */
export function parsePlannerMessage(raw: unknown): PlannerMessage | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const o = raw as Record<string, unknown>;
  switch (o["type"]) {
    case "ready":
    case "chooseRelease":
    case "refresh":
    case "lock":
    case "unlock":
    case "confirmMove":
    case "cancelMove":
      return { type: o["type"] };
    case "setOptions": {
      const list = o["options"];
      if (!Array.isArray(list) || list.length > MAX_LIST) return undefined;
      const options: PlannerOption[] = [];
      for (const item of list) {
        const option = parseOption(item);
        if (!option) return undefined;
        options.push(option);
      }
      return { type: "setOptions", options };
    }
    case "drop":
      return isId(o["id"]) && isKey(o["lane"]) && isDay(o["day"])
        ? { type: "drop", id: o["id"], lane: o["lane"], day: o["day"] }
        : undefined;
    case "undo":
      return isKey(o["group"]) ? { type: "undo", group: o["group"] } : undefined;
    case "setEpicColour": {
      const colour = o["colour"];
      return isId(o["id"]) &&
        typeof colour === "string" &&
        colour.length <= MAX_COLOUR &&
        /^[#\w(),.% -]*$/.test(colour)
        ? { type: "setEpicColour", id: o["id"], colour }
        : undefined;
    }
    case "openItem":
      return isId(o["id"]) ? { type: "openItem", id: o["id"] } : undefined;
    default:
      return undefined;
  }
}
