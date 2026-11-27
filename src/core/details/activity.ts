import type {
  ActivityEvent,
  ActivityEventKind,
  ActivityKind,
  ActivityModel,
} from "../../webview/detailsProtocol";
import { stateInfo } from "../process/stateCategory";
import type { DetailsInputs } from "./inputs";
import { shortDate } from "./dates";

// The Activity section (012/FR-015, research R4 and R10): state changes from the item's updates,
// PR events from the PR answers, pushes from the iterations, votes from the `VoteUpdate` threads,
// CI runs from the PR builds; newest first. A part that was not read (the PR, its iterations,
// threads or builds) gives no events and no message (constitution II). Pure.

type Item = NonNullable<DetailsInputs["item"]>;
type Rec = Record<string, unknown>;

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const KIND_LABELS: Record<ActivityKind, string> = {
  states: "States",
  pullRequests: "Pull requests",
  reviews: "Reviews",
  ci: "CI",
};
const KIND_ORDER: ActivityKind[] = ["states", "pullRequests", "reviews", "ci"];

const GROUP: Record<ActivityEventKind, ActivityKind> = {
  state: "states",
  prCreated: "pullRequests",
  prCompleted: "pullRequests",
  push: "pullRequests",
  vote: "reviews",
  ci: "ci",
};

const rec = (v: unknown): Rec | undefined =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Rec) : undefined;
const str = (v: unknown): string | undefined => (typeof v === "string" && v !== "" ? v : undefined);
const validDate = (v: unknown): string | undefined => {
  const s = str(v);
  // `9999-…` is the latest update's open `revisedDate`, never an event's moment.
  return s && !Number.isNaN(Date.parse(s)) && !s.startsWith("9999") ? s : undefined;
};
const branch = (ref: unknown): string | undefined => str(ref)?.replace(/^refs\/heads\//, "");

type Me = NonNullable<DetailsInputs["me"]>;

function whoOf(person: unknown, me: Me | undefined): string | undefined {
  const p = rec(person);
  if (!p) return undefined;
  const same = (a: unknown, b: string | undefined) =>
    typeof a === "string" && a !== "" && b !== undefined && a.toLowerCase() === b.toLowerCase();
  if (
    me &&
    (same(p["id"], me.id) ||
      same(p["uniqueName"], me.uniqueName) ||
      same(p["displayName"], me.displayName))
  )
    return "You";
  return str(p["displayName"]);
}

function prLink(pr: Rec): string | undefined {
  const id = Number(pr["pullRequestId"]);
  const repo = rec(pr["repository"]);
  const web = str(repo?.["webUrl"]);
  if (web) return `${web}/pullrequest/${id}`;
  // The repository's API URL names the same repository in the web UI.
  const api = str(repo?.["url"]);
  return api && api.includes("/_apis/git/repositories/")
    ? `${api.replace("/_apis/git/repositories/", "/_git/")}/pullrequest/${id}`
    : undefined;
}

function duration(start: unknown, finish: unknown): string | undefined {
  const a = Date.parse(str(start) ?? "");
  const b = Date.parse(str(finish) ?? "");
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return undefined;
  const s = Math.round((b - a) / 1000);
  if (s < 60) return `${s} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return min % 60 === 0 ? `${h} h` : `${h} h ${min % 60} min`;
}

export function buildActivity(item: Item, inputs: DetailsInputs): ActivityModel {
  const a = inputs.activity;
  const empty = (state: ActivityModel["state"]): ActivityModel => ({
    state,
    events: [],
    kinds: [],
    spansYears: false,
  });
  if (!a) return empty("notLoaded");
  if (a.state === "loading") return empty("loading");

  const out: ActivityEvent[] = [];
  const add = (
    date: string,
    kind: ActivityEventKind,
    text: string,
    extra: Partial<ActivityEvent> = {},
  ) => {
    const d = new Date(date);
    out.push({
      date,
      dateText: shortDate(date, inputs.now),
      day: DAYS[d.getDay()]!,
      year: d.getFullYear(),
      kind,
      group: GROUP[kind],
      text,
      ...extra,
    });
  };

  // State changes.
  for (const u of a.updates) {
    const change = rec(rec(u["fields"])?.["System.State"]);
    const to = str(change?.["newValue"]);
    if (!to) continue;
    const from = str(change?.["oldValue"]);
    if (from === to) continue;
    const date =
      validDate(rec(rec(u["fields"])?.["System.ChangedDate"])?.["newValue"]) ??
      validDate(u["revisedDate"]);
    if (!date) continue;
    const info = inputs.process ? stateInfo(inputs.process, item.type, to) : undefined;
    const color = info?.color
      ? info.color.startsWith("#")
        ? info.color
        : `#${info.color}`
      : undefined;
    const who = whoOf(u["revisedBy"], inputs.me);
    add(date, "state", from ? `moved it from ${from} to ${to}` : `created it in ${to}`, {
      ...(who ? { who } : {}),
      state: {
        name: to,
        category: info?.category ?? "Unknown",
        ...(color ? { color } : {}),
      },
    });
  }

  for (const p of a.pullRequests) {
    const pr = p.pr;
    const num = pr["pullRequestId"];
    if (typeof num !== "number") continue;
    const label = `PR !${num}`;
    const link = prLink(pr);
    const linkPart = link ? { link } : {};
    const created = validDate(pr["creationDate"]);
    const target = branch(pr["targetRefName"]);
    if (created) {
      const who = whoOf(pr["createdBy"], inputs.me);
      add(created, "prCreated", `created ${label}${target ? ` into ${target}` : ""}`, {
        ...(who ? { who } : {}),
        ...linkPart,
      });
    }
    const closed = validDate(pr["closedDate"]);
    if (pr["status"] === "completed" && closed) {
      let who = whoOf(pr["closedBy"], inputs.me);
      if (!who) {
        // The completing user from the status thread, when the answer lacks `closedBy`.
        const t = p.threads?.find(
          (x) => str(rec(rec(x["properties"])?.["CodeReviewStatus"])?.["$value"]) === "Completed",
        );
        const c = Array.isArray(t?.["comments"]) ? rec(t["comments"][0]) : undefined;
        who = whoOf(c?.["author"], inputs.me);
      }
      add(closed, "prCompleted", `completed ${label}`, { ...(who ? { who } : {}), ...linkPart });
    }

    // Pushes: iteration 1 is the PR's creation, already an event.
    const source = branch(pr["sourceRefName"]);
    for (const it of p.iterations ?? []) {
      if (it["id"] === 1 || it["reason"] !== "push") continue;
      const date = validDate(it["createdDate"]);
      if (!date) continue;
      const n = Array.isArray(it["commits"]) ? it["commits"].length : 0;
      const where = source ? ` to ${source}` : "";
      const who = whoOf(it["author"], inputs.me) ?? whoOf(pr["createdBy"], inputs.me);
      add(
        date,
        "push",
        n > 0 ? `pushed ${n} commit${n === 1 ? "" : "s"}${where}` : `pushed${where}`,
        {
          ...(who ? { who } : {}),
          ...linkPart,
        },
      );
    }

    // Votes: `VoteUpdate` system threads; the comment's author is the voter.
    for (const t of p.threads ?? []) {
      const props = rec(t["properties"]);
      if (str(rec(props?.["CodeReviewThreadType"])?.["$value"]) !== "VoteUpdate") continue;
      const vote = Number(rec(props?.["CodeReviewVoteResult"])?.["$value"]);
      if (!Number.isFinite(vote) || vote === 0) continue; // a reset is left out
      const date = validDate(t["publishedDate"]);
      if (!date) continue;
      const first = Array.isArray(t["comments"]) ? rec(t["comments"][0]) : undefined;
      const who = whoOf(first?.["author"], inputs.me);
      const text =
        vote >= 10
          ? `approved ${label}`
          : vote > 0
            ? `approved ${label} with suggestions`
            : vote <= -10
              ? `rejected ${label}`
              : `is waiting for the author on ${label}`;
      add(date, "vote", text, { ...(who ? { who } : {}), vote, ...linkPart });
    }

    // CI runs.
    for (const b of p.builds ?? []) {
      const date = validDate(b["finishTime"]);
      if (!date) continue;
      const raw = str(b["result"]);
      const result = raw === "succeeded" ? "succeeded" : raw === "failed" ? "failed" : "other";
      const took = duration(b["startTime"], b["finishTime"]);
      const verb =
        result === "succeeded"
          ? "passed"
          : result === "failed"
            ? "failed"
            : raw === "canceled"
              ? "was canceled"
              : raw === "partiallySucceeded"
                ? "partially succeeded"
                : "ended";
      const web = str(rec(rec(b["_links"])?.["web"])?.["href"]);
      add(date, "ci", `${verb} on ${label}${took ? ` in ${took}` : ""}`, {
        who: "CI",
        result,
        ...(web ? { link: web } : {}),
      });
    }
  }

  // Newest first; equal moments keep a stable, later-read-first order.
  const events = out
    .map((e, i) => ({ e, i }))
    .sort((x, y) => Date.parse(y.e.date) - Date.parse(x.e.date) || y.i - x.i)
    .map((x) => x.e);
  const kinds = KIND_ORDER.map((kind) => ({
    kind,
    label: KIND_LABELS[kind],
    count: events.filter((e) => e.group === kind).length,
  })).filter((k) => k.count > 0);
  return {
    state: "ready",
    events,
    kinds,
    spansYears: new Set(events.map((e) => e.year)).size > 1,
  };
}
