// oxlint-disable unicorn/no-thenable -- `then` is the name of the dependency end (plan Data)
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetRegistry } from "./data/dataLayer";
import { makeGateway, sentBody } from "../../test/support/fakeGateway";
import type { ProjectSlug } from "../../test/fixtures";
import {
  addEdit,
  convertEdit,
  removeEdit,
  type LinkEdit,
  type LinkKind,
} from "../core/planner/linkEdits";
import { buildPlannerModel } from "../core/planner/model";
import { plannerFixture } from "../core/planner/plannerFixture";
import type { ProcessModel } from "../core/process/model";
import type { ChangeGroup, PlannerHostMessage } from "../webview/plannerProtocol";
import type { Connection } from "./connectionStore";
import type { LoadedPlan } from "./plannerStore";
import { CHANGES_KEY, PlannerWriter } from "./plannerWriter";

// Link writes and their undo (034 T003) against the recorded items of the four processes: the relations come from
// a small fake that answers like Azure DevOps (API-WI-22, API-WI-26): both ends list a link, a link-only PATCH keeps `rev`.

const connection: Connection = {
  org: "o",
  project: "P",
  projectId: "pid",
  templateTypeId: "t",
  source: "settings",
  auth: "pat",
};
const PRED = "System.LinkTypes.Dependency-Reverse";
const SUCC = "System.LinkTypes.Dependency-Forward";
const REL = "System.LinkTypes.Related";
const DUP_OF = "System.LinkTypes.Duplicate-Reverse";
const DUPS = "System.LinkTypes.Duplicate-Forward";
const MIRROR: Record<string, string> = {
  [PRED]: SUCC,
  [SUCC]: PRED,
  [REL]: REL,
  [DUP_OF]: DUPS,
  [DUPS]: DUP_OF,
};
const url = (id: number): string => `https://dev.azure.com/o/_apis/wit/workItems/${String(id)}`;
const idOfUrl = (u: string): number => Number(/(\d+)$/.exec(u)?.[1]);

const dep = (first: number, then: number): LinkKind => ({ kind: "dependency", first, then });
const related = (a: number, b: number): LinkKind => ({ kind: "related", a, b });
const duplicate = (d: number, of: number): LinkKind => ({ kind: "duplicate", duplicate: d, of });

const releases = [
  ["scrum", "My Scrum project"],
  ["agile", "My Agile Project"],
  ["basic", "My basic project"],
  ["cmmi", "My CMMI project"],
] as const;

type Rel = { rel: string; url: string };

function setup(
  slug: ProjectSlug,
  path: string,
  over: { rev?: number; conflict?: boolean; hook?: boolean } = {},
) {
  const model = buildPlannerModel(plannerFixture(slug, { kind: "node", path }));
  const cards = model.items.filter((i) => i.level === "requirement" || i.level === "bug");
  const linked = (a: number, b: number): boolean =>
    model.items.some(
      (i) => i.id === a && (i.predecessorIds.includes(b) || i.successorIds.includes(b)),
    );
  // Three cards with no link between them.
  const free = cards.filter((x) => cards.every((y) => x.id === y.id || !linked(x.id, y.id)));
  const [a, b, c] = free.map((i) => i.id) as [number, number, number];
  const loaded = { release: { kind: "node", path }, model, cadences: [] } as unknown as LoadedPlan;
  const relations = new Map<number, Rel[]>();
  const rels = (id: number): Rel[] => {
    let list = relations.get(id);
    if (!list) {
      list = [{ rel: "System.LinkTypes.Hierarchy-Reverse", url: url(900) }];
      relations.set(id, list);
    }
    return list;
  };
  const revs = new Map<number, number>();
  const patches: { id: number; body: { op: string; path: string; value?: unknown }[] }[] = [];
  let reads = 0;
  const { gateway } = makeGateway((u, init) => {
    if (init.method === "PATCH") {
      const id = Number(u.pathname.split("/").pop());
      const body = sentBody<{ op: string; path: string; value?: Rel }[]>(init);
      patches.push({ id, body });
      if (over.conflict) return { status: 412, body: { message: "rev", typeKey: "X" } };
      for (const op of body) {
        if (op.op === "remove") {
          const index = Number(op.path.split("/").pop());
          const [gone] = rels(id).splice(index, 1);
          if (gone) {
            const other = rels(idOfUrl(gone.url));
            const at = other.findIndex((r) => r.rel === MIRROR[gone.rel] && idOfUrl(r.url) === id);
            if (at >= 0) other.splice(at, 1);
          }
        }
        if (op.op === "add" && op.value) {
          rels(id).push(op.value);
          rels(idOfUrl(op.value.url)).push({ rel: MIRROR[op.value.rel]!, url: url(id) });
        }
      }
      // A link-only write keeps the revision (API-WI-26).
      return { body: { id, rev: revs.get(id) ?? over.rev ?? 7, fields: {}, url: "" } };
    }
    const ids = (sentBody<{ ids: number[] }>(init).ids ?? []) as number[];
    reads++;
    return {
      body: {
        value: ids.map((id) => ({
          id,
          rev: revs.get(id) ?? over.rev ?? 7,
          fields: {},
          relations: rels(id),
          url: "",
        })),
      },
    };
  });
  const store = new Map<string, unknown>();
  const posted: PlannerHostMessage[] = [];
  const reload = vi.fn(() => Promise.resolve());
  const applied: LinkEdit[] = [];
  const writer = new PlannerWriter({
    gateway,
    connection: () => connection,
    plan: () => loaded,
    process: () => Promise.resolve({ types: [], bugTypes: [], hiddenTypes: [] } as ProcessModel),
    storage: {
      get: <T>(k: string) => store.get(k) as T | undefined,
      update: (k, v) => void store.set(k, v),
    },
    reload,
    ...(over.hook === false ? {} : { applyLinkEdit: (e: LinkEdit) => void applied.push(e) }),
    post: (m) => void posted.push(m),
    now: () => 1_000,
    newId: () => "g1",
  });
  const log = (): ChangeGroup[] => (store.get(CHANGES_KEY) as Record<string, ChangeGroup[]>)[path]!;
  return { writer, patches, posted, reload, applied, rels, revs, a, b, c, reads: () => reads, log };
}

describe.each(releases)("PlannerWriter writeLink, %s", (slug, path) => {
  it("a new dependency: one fresh read, one PATCH on the second item, rev from the answer, model in place", async () => {
    const t = setup(slug, path);
    await t.writer.writeLink(addEdit(dep(t.a, t.b)));
    expect(t.reads()).toBe(1);
    expect(t.patches).toEqual([
      {
        id: t.b,
        body: [
          { op: "test", path: "/rev", value: 7 },
          { op: "add", path: "/relations/-", value: { rel: PRED, url: url(t.a) } },
        ],
      },
    ]);
    expect(t.applied).toEqual([addEdit(dep(t.a, t.b))]);
    expect(t.reload).not.toHaveBeenCalled();
    expect(t.log()[0]).toMatchObject({
      title: `Linked #${String(t.a)} → #${String(t.b)}`,
      lines: [{ id: t.b, rev: 7, link: { added: dep(t.a, t.b) } }],
    });
    expect(t.posted.some((m) => m.type === "error")).toBe(false);
  });

  it("Undo removes it on a fresh read, testing the rev of our write (not rev + 1); a second Undo does nothing", async () => {
    const t = setup(slug, path);
    await t.writer.writeLink(addEdit(dep(t.a, t.b)));
    await t.writer.undo("g1");
    expect(t.patches[1]).toEqual({
      id: t.b,
      body: [
        { op: "test", path: "/rev", value: 7 },
        { op: "remove", path: "/relations/1" },
      ],
    });
    expect(t.rels(t.a).map((r) => r.rel)).not.toContain(SUCC);
    expect(t.applied.at(-1)).toEqual(removeEdit(dep(t.a, t.b), t.b));
    expect(t.log()[0]?.state).toBe("undone");
    await t.writer.undo("g1");
    expect(t.patches).toHaveLength(2);
  });

  it("a conversion Related to dependency is one PATCH (remove, add) and Undo is one PATCH back", async () => {
    const t = setup(slug, path);
    await t.writer.writeLink(addEdit(related(t.a, t.b)));
    await t.writer.writeLink(convertEdit(related(t.a, t.b), dep(t.a, t.b)));
    expect(t.patches[1]?.body.map((o) => o.op)).toEqual(["test", "remove", "add"]);
    expect(t.rels(t.b).map((r) => r.rel)).toEqual(["System.LinkTypes.Hierarchy-Reverse", PRED]);
    expect(t.log()[0]).toMatchObject({
      title: `Changed #${String(t.a)} ↔ #${String(t.b)} to #${String(t.a)} → #${String(t.b)}`,
      lines: [{ link: { removed: related(t.a, t.b), added: dep(t.a, t.b) } }],
    });
    await t.writer.undo("g1");
    expect(t.rels(t.b).map((r) => r.rel)).toEqual(["System.LinkTypes.Hierarchy-Reverse", REL]);
  });

  it("a delete removes on the item that holds it; Undo adds it back", async () => {
    const t = setup(slug, path);
    await t.writer.writeLink(addEdit(duplicate(t.a, t.b)));
    expect(t.patches[0]?.body[1]).toMatchObject({ value: { rel: DUP_OF, url: url(t.b) } });
    await t.writer.writeLink(removeEdit(duplicate(t.a, t.b), t.a));
    expect(t.patches[1]).toEqual({
      id: t.a,
      body: [
        { op: "test", path: "/rev", value: 7 },
        { op: "remove", path: "/relations/1" },
      ],
    });
    expect(t.rels(t.b).map((r) => r.rel)).toEqual(["System.LinkTypes.Hierarchy-Reverse"]);
  });

  it("refuses itself, an item outside the plan, one already there and a cycle: nothing read or written", async () => {
    const t = setup(slug, path);
    await t.writer.writeLink(addEdit(dep(t.a, t.a)));
    await t.writer.writeLink(addEdit(dep(t.a, 99999)));
    expect(t.patches).toEqual([]);
    expect(t.reads()).toBe(0);
    await t.writer.writeLink(addEdit(dep(t.a, t.b)));
    expect(t.patches).toHaveLength(1);
    t.patches.length = 0;
    // The loaded model still has no link a→b (the store patches it through `applyLinkEdit`): the fresh read says "already".
    await t.writer.writeLink(addEdit(dep(t.a, t.b)));
    expect(t.patches).toEqual([]);
    expect(t.posted.filter((m) => m.type === "error")).toHaveLength(3);
  });

  it("the link gone on the fresh read writes nothing, shows an error and reloads", async () => {
    const t = setup(slug, path);
    await t.writer.writeLink(removeEdit(dep(t.a, t.b), t.b));
    expect(t.patches).toEqual([]);
    expect(t.posted.at(-1)).toMatchObject({ type: "error" });
    expect(t.applied).toEqual([]);
    expect(t.reload).toHaveBeenCalledOnce();
  });

  it("Undo of a link that is gone or replaced is a conflict line, nothing written", async () => {
    const t = setup(slug, path);
    await t.writer.writeLink(addEdit(dep(t.a, t.b)));
    // Someone deleted it in the web UI.
    t.rels(t.b).pop();
    await t.writer.undo("g1");
    expect(t.patches).toHaveLength(1);
    expect(t.log()[0]).toMatchObject({
      state: "applied",
      error: `#${String(t.b)} was changed by someone else since; left as it is`,
    });
  });

  it("a 412 on the PATCH is a conflict line, nothing recorded", async () => {
    const t = setup(slug, path, { conflict: true });
    await t.writer.writeLink(addEdit(dep(t.a, t.b)));
    expect(t.posted.find((m) => m.type === "error")).toMatchObject({
      message: `#${String(t.b)} was changed by someone else since; left as it is`,
    });
    expect(t.applied).toEqual([]);
  });
});

// The data layers are shared by organization: each test starts with none.
beforeEach(() => resetRegistry());

describe("PlannerWriter writeLink, without the model hook", () => {
  it("reloads the plan", async () => {
    const [slug, path] = releases[0];
    const t = setup(slug, path, { hook: false });
    await t.writer.writeLink(addEdit(dep(t.a, t.b)));
    expect(t.reload).toHaveBeenCalledTimes(1);
  });
});
