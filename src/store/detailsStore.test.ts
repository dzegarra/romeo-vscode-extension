import { describe, expect, it, vi } from "vitest";
import { makeGateway } from "../../test/support/fakeGateway";
import { readWorkItems } from "../azdo/batch";
import { DiskCache, type DiskStore } from "../azdo/diskCache";
import {
  imageAsDataUri,
  projectFields,
  typeFields,
  typeXmlForm,
  type UpdateStateResult,
} from "../azdo/endpoints/wit";
import { typeRules } from "../azdo/endpoints/process";
import { cardSettings } from "../azdo/endpoints/work";
import { DEFAULT_DETAILS_SETTINGS, type DetailsInputs } from "../core/details/inputs";
import type { WorkItem } from "../core/myWork/model";
import type { TeamBacklogModel } from "../core/process/model";
import type { Connection } from "./connectionStore";
import { DetailsStore, type DetailsDeps } from "./detailsStore";

// Request counts of the details panel's data (012 T018, SC-001, FR-016), through the real
// endpoints and a fake gateway that serves a small organization.

const ORG = "o";
const connection: Connection = {
  org: ORG,
  project: "P",
  projectId: "pid",
  templateTypeId: "tpl",
  source: "settings",
  auth: "pat",
};

const rel = (rel: string, id: number) => ({
  rel,
  url: `https://dev.azure.com/${ORG}/_apis/wit/workItems/${id}`,
});

function wi(
  id: number,
  fields: Record<string, unknown> = {},
  relations: { rel: string; url: string }[] = [],
) {
  return {
    id,
    rev: 1,
    url: "",
    fields: {
      "System.TeamProject": "P",
      "System.WorkItemType": "Story",
      "System.State": "Active",
      "System.Title": `Item ${id}`,
      ...fields,
    },
    relations,
  };
}

// 1 has parent 10 and child 2; 3 is a task of nothing; 99 does not exist (deleted later).
const world = new Map<number, ReturnType<typeof wi>>([
  [
    1,
    wi(1, {}, [
      rel("System.LinkTypes.Hierarchy-Reverse", 10),
      rel("System.LinkTypes.Hierarchy-Forward", 2),
    ]),
  ],
  [2, wi(2, { "System.Parent": 1 })],
  [3, wi(3, {}, [rel("System.LinkTypes.Hierarchy-Reverse", 4)])],
  [4, wi(4)],
  [10, wi(10, { "System.WorkItemType": "Feature" })],
  // A chain of ancestors: 50 under 51 under 52 under 53 (never answered: deleted).
  [50, wi(50, { "System.Parent": 51 })],
  [51, wi(51, { "System.Parent": 52, "System.WorkItemType": "Feature" })],
  [52, wi(52, { "System.Parent": 53, "System.WorkItemType": "Epic" })],
  [60, wi(60, { "System.WorkItemType": "Broken" })],
]);

const FORM_XML = `<FORM><Layout><TabGroup><Tab Label="Details"><Group Label="Planning"><Control FieldName="Microsoft.VSTS.Common.Priority" Label="Prio&amp;rity" Type="FieldControl"/></Group></Tab></TabGroup></Layout></FORM>`;

const png = new Uint8Array([137, 80, 78, 71]);
const own = `https://dev.azure.com/${ORG}/P/_apis/wit/attachments/abc?fileName=a.png`;

function setup(
  held: Record<number, { expanded: boolean }> = {},
  extra: Partial<DetailsDeps> = {},
  disk?: DiskStore,
) {
  const { gateway, calls, advance, now } = makeGateway((url, init) => {
    const path = url.pathname;
    if (path.endsWith("/workitemsbatch")) {
      const ids = (JSON.parse(init.body as string) as { ids: number[] }).ids;
      return { body: { value: ids.flatMap((i) => world.get(i) ?? []) } };
    }
    if (path.endsWith("/cardsettings"))
      return {
        body: {
          cards: {
            Story: [{ fieldIdentifier: "Microsoft.VSTS.Common.Priority" }],
          },
        },
      };
    if (path.endsWith("/wit/fields"))
      return {
        body: {
          value: [
            {
              referenceName: "System.Description",
              name: "Description",
              type: "html",
            },
          ],
        },
      };
    if (path.endsWith("/fields") && path.includes("/wit/workitemtypes/"))
      return {
        body: {
          value: [
            { referenceName: "System.Title", alwaysRequired: true },
            { referenceName: "System.Description", alwaysRequired: false },
          ],
        },
      };
    if (path.endsWith("/rules"))
      return {
        body: {
          value: [
            {
              conditions: [{ conditionType: "when", field: "System.State", value: "Done" }],
              actions: [
                {
                  actionType: "makeRequired",
                  targetField: "System.Description",
                },
              ],
            },
          ],
        },
      };
    if (path.includes("/wit/workitemtypes/")) {
      if (path.endsWith("/Broken")) return { status: 404, body: { message: "gone" } };
      return { body: { name: "Story", xmlForm: FORM_XML } };
    }
    if (path.includes("/attachments/"))
      return { body: png, headers: { "content-type": "image/png" } };
    throw new Error(`unexpected ${path}`);
  });
  const count = (re: RegExp) => calls.filter((c) => re.test(c.url.pathname)).length;
  const processModel = vi.fn(() =>
    Promise.resolve({
      types: [
        {
          name: "Story",
          referenceName: "Proc.Story",
          disabled: false,
          states: [],
        },
        { name: "Epic", disabled: false, states: [] },
      ],
      bugTypes: [],
      hiddenTypes: [],
    }),
  );
  const backlog = {
    levels: [{ id: "Microsoft.RequirementCategory", types: ["Story"] }],
  } as unknown as TeamBacklogModel;
  const deps: DetailsDeps = {
    connection: () => connection,
    read: (org, ids, shape) => readWorkItems(gateway, org, ids, shape),
    held: (id) => {
      const h = held[id];
      const item = world.get(id);
      return h && item ? { item: item as WorkItem, expanded: h.expanded } : undefined;
    },
    card: () => undefined,
    sprints: () => [],
    settings: () => DEFAULT_DETAILS_SETTINGS,
    processes: { processModel },
    projectRef: (org, project) => Promise.resolve({ org, project, templateTypeId: "tpl" }),
    followedTeam: () => Promise.resolve({ team: "T", backlog }),
    cardSettings: (org, project, team, board) => cardSettings(gateway, org, project, team, board),
    projectFields: (org, project) => projectFields(gateway, org, project),
    typeForm: (org, project, type) => typeXmlForm(gateway, org, project, type),
    typeFields: (org, project, type) => typeFields(gateway, org, project, type),
    typeRules: (org, processId, ref) => typeRules(gateway, org, processId, ref),
    image: (org, url) => imageAsDataUri(gateway, org, url),
    writeState: () => Promise.reject(new Error("unexpected write")),
    ...(disk ? { disk: new DiskCache(disk) } : {}),
    now,
    ...extra,
  };
  const store = new DetailsStore(deps);
  return {
    store,
    gateway,
    calls,
    count,
    advance,
    now,
    processModel,
    batches: () => count(/workitemsbatch/),
  };
}

const listed = {
  1: { expanded: true },
  2: { expanded: false },
  10: { expanded: false },
};

describe("DetailsStore.open (R5, SC-001)", () => {
  it("a listed item with all its linked items in the sidebar costs 0 item reads", async () => {
    const t = setup(listed);
    const inputs = await t.store.open(1);
    expect(t.batches()).toBe(0);
    expect(inputs.item?.id).toBe(1);
    expect(inputs.item?.project).toBe("P");
    expect(inputs.linked.map((l) => l.id)).toEqual([2, 10]);
    expect(inputs.linked[0]).toMatchObject({
      type: "Story",
      title: "Item 2",
      parent: 1,
    });
  });

  it("a listed item with a linked item the sidebar lacks costs 1 batch (SC-001)", async () => {
    const t = setup({ 1: { expanded: true }, 2: { expanded: false } });
    const inputs = await t.store.open(1);
    expect(t.batches()).toBe(1);
    expect(inputs.linked.map((l) => l.id)).toEqual([2, 10]);
  });

  it("another item costs 2 batches at most, and one process model", async () => {
    const t = setup(listed);
    const inputs = await t.store.open(3);
    expect(t.batches()).toBe(2); // the item, then its parent
    expect(inputs.linked.map((l) => l.id)).toEqual([4]);
    expect(t.processModel).toHaveBeenCalledTimes(1);
    expect(inputs.process).toBeDefined();
  });

  it("card settings and field metadata: one request each, cached for an hour", async () => {
    const t = setup(listed);
    const first = await t.store.open(1);
    await t.store.open(1);
    expect(t.count(/cardsettings/)).toBe(1);
    expect(t.count(/\/wit\/fields$/)).toBe(1);
    expect(first.cardSettings).toMatchObject({
      status: "known",
      value: ["Microsoft.VSTS.Common.Priority"],
    });
    expect(first.fieldMeta).toEqual([
      {
        referenceName: "System.Description",
        name: "Description",
        type: "html",
      },
    ]);
    t.advance(61 * 60 * 1000);
    await t.store.open(1);
    expect(t.count(/cardsettings/)).toBe(2);
    expect(t.count(/\/wit\/fields$/)).toBe(2);
  });

  it("no followed team, or no level for the type: no card settings, tags only", async () => {
    const noTeam = setup(listed, {
      followedTeam: () => Promise.resolve(undefined),
    });
    expect((await noTeam.store.open(1)).cardSettings).toBeUndefined();
    expect(noTeam.count(/cardsettings/)).toBe(0);
    const noLevel = setup(listed, {
      followedTeam: () => Promise.resolve({ team: "T", backlog: { levels: [] } as never }),
    });
    expect((await noLevel.store.open(1)).cardSettings).toBeUndefined();
    expect(noLevel.count(/cardsettings/)).toBe(0);
  });

  it("a signed-out connection gives signedOut and no request", async () => {
    const t = setup(listed, { connection: () => undefined });
    const inputs = await t.store.open(1);
    expect(inputs.signedOut).toBe(true);
    expect(t.calls).toHaveLength(0);
  });

  it("an item that cannot be read gives inputs without item", async () => {
    const t = setup({});
    expect((await t.store.open(99)).item).toBeUndefined();
  });

  it("emits the inputs it gathers", async () => {
    const t = setup(listed);
    const seen: number[] = [];
    t.store.onDidChange((u) => seen.push(u.id));
    await t.store.open(1);
    expect(seen).toEqual([1]);
  });
});

describe("DetailsStore.refresh (FR-016)", () => {
  it("a hidden panel costs nothing at a cycle", async () => {
    const t = setup({});
    await t.store.open(3);
    const before = t.calls.length;
    await t.store.refresh([]);
    expect(t.calls).toHaveLength(before);
  });

  it("reads the visible items and their linked items in one batch", async () => {
    const t = setup({});
    await t.store.open(3); // 2 batches
    const before = t.batches();
    await t.store.refresh([3]);
    expect(t.batches() - before).toBe(1);
  });

  it("a listed item with its linked items in the sidebar costs nothing", async () => {
    const t = setup(listed);
    await t.store.open(1);
    await t.store.refresh([1]);
    expect(t.batches()).toBe(0);
  });

  it("a deleted item is unreadable at the next refresh", async () => {
    const t = setup({});
    expect((await t.store.open(3)).item?.id).toBe(3);
    world.delete(3);
    try {
      const seen: DetailsInputs[] = [];
      t.store.onDidChange((u) => seen.push(u.inputs));
      await t.store.refresh([3]);
      expect(seen).toHaveLength(1);
      expect(seen[0]!.item).toBeUndefined();
      expect(t.store.inputs(3)?.item).toBeUndefined();
    } finally {
      world.set(3, wi(3, {}, [rel("System.LinkTypes.Hierarchy-Reverse", 4)]));
    }
  });

  it("a failed refresh keeps what is on screen and emits nothing", async () => {
    let fail = false;
    const inner = setup({});
    const t = setup(
      {},
      {
        read: (org, ids, shape) =>
          fail
            ? Promise.reject(new Error("offline"))
            : readWorkItems(inner.gateway, org, ids, shape),
      },
    );
    await t.store.open(3);
    fail = true;
    const seen: number[] = [];
    t.store.onDidChange((u) => seen.push(u.id));
    await t.store.refresh([3]);
    expect(seen).toEqual([]);
    expect(t.store.inputs(3)?.item?.id).toBe(3);
  });
});

describe("DetailsStore.loadImages (R6, 006/FR-005)", () => {
  const memory = (): DiskStore & { puts: number } => {
    const m = new Map<string, { data: unknown; metadata: Record<string, never> }>();
    return {
      puts: 0,
      get: (k) => Promise.resolve(m.get(k)),
      put(k, data) {
        this.puts++;
        m.set(k, { data, metadata: {} });
        return Promise.resolve();
      },
    };
  };

  it("downloads an organization image once, keeps it on disk, and emits it", async () => {
    const disk = memory();
    const t = setup(listed, {}, disk);
    await t.store.open(1);
    const seen: DetailsInputs[] = [];
    t.store.onDidChange((u) => seen.push(u.inputs));
    await t.store.loadImages(1, [own]);
    expect(t.count(/attachments/)).toBe(1);
    expect(seen[0]!.images?.[own]).toMatch(/^data:image\/png;base64,/);
    // A second open (a new store, as after a restart) finds it on disk: 0 requests.
    const again = setup(listed, {}, disk);
    await again.store.open(1);
    await again.store.loadImages(1, [own]);
    expect(again.count(/attachments/)).toBe(0);
    expect(again.store.inputs(1)?.images?.[own]).toMatch(/^data:image\/png/);
  });

  it("the same store does not download an image twice", async () => {
    const t = setup(listed);
    await t.store.open(1);
    await t.store.loadImages(1, [own, own]);
    await t.store.loadImages(1, [own]);
    expect(t.count(/attachments/)).toBe(1);
  });

  it("an image of another host sends no request and is left out", async () => {
    const t = setup(listed);
    await t.store.open(1);
    await t.store.loadImages(1, ["https://example.com/a.png"]);
    expect(t.count(/attachments/)).toBe(0);
    expect(t.calls.some((c) => c.url.host === "example.com")).toBe(false);
    expect(t.store.inputs(1)?.images ?? {}).toEqual({});
  });

  it("a failed download is left out, never thrown", async () => {
    const t = setup(listed, {
      image: () => Promise.reject(new Error("offline")),
    });
    await t.store.open(1);
    await expect(t.store.loadImages(1, [own])).resolves.toBeUndefined();
    expect(t.store.inputs(1)?.images ?? {}).toEqual({});
  });
});

describe("DetailsStore ancestors (FR-002)", () => {
  it("reads one batch per level above the parent, then the chain is complete", async () => {
    const t = setup();
    const inputs = await t.store.open(50);
    // 1: the item, 2: its parent, 3: 52, 4: 53 (not answered).
    expect(t.batches()).toBe(4);
    expect(inputs.linked.map((l) => l.id)).toEqual([51]);
    expect(inputs.ancestors?.map((l) => l.id)).toEqual([52]);
    await t.store.open(50);
    expect(t.batches()).toBe(4); // an unreadable ancestor is not asked again
  });

  it("an ancestor the sidebar holds costs nothing", async () => {
    const t = setup({
      51: { expanded: false },
      52: { expanded: false },
      53: { expanded: false },
    });
    world.set(53, wi(53, { "System.WorkItemType": "Epic" }));
    try {
      await t.store.open(50);
      expect(t.batches()).toBe(1); // only the item itself
    } finally {
      world.delete(53);
    }
  });

  it("a parent chain read once is kept for the next open", async () => {
    const t = setup();
    await t.store.open(51);
    const before = t.batches();
    await t.store.open(51);
    expect(t.batches()).toBe(before);
  });

  it("a failed ancestor read leaves the item readable", async () => {
    const t = setup();
    const calls = { n: 0 };
    const s = setup(
      {},
      {
        read: (org, ids, shape) => {
          calls.n++;
          if (calls.n === 3) return Promise.reject(new Error("offline"));
          return readWorkItems(t.gateway, org, ids, shape);
        },
      },
    );
    const inputs = await s.store.open(50);
    expect(inputs.item?.id).toBe(50);
    expect(inputs.ancestors).toBeUndefined();
  });
});

describe("DetailsStore type form (FR-006, API-PROCX-22)", () => {
  it("reads the type's form once per project and type and keeps only the parsed form", async () => {
    const t = setup(listed);
    const a = await t.store.open(1);
    expect(t.count(/workitemtypes\/Story$/)).toBe(1);
    expect(a.form).toEqual({
      groups: [
        {
          label: "Planning",
          fields: [{ ref: "Microsoft.VSTS.Common.Priority", label: "Priority" }],
        },
      ],
    });
    await t.store.open(2);
    await t.store.open(1);
    expect(t.count(/workitemtypes\/[^/]+$/)).toBe(1);
    t.advance(2 * 60 * 60 * 1000);
    await t.store.open(1);
    expect(t.count(/workitemtypes\/[^/]+$/)).toBe(2);
  });

  it("an unreadable form leaves the plain list, and is not asked again at once", async () => {
    const t = setup({ 60: { expanded: true } });
    const a = await t.store.open(60);
    expect(a.item?.id).toBe(60);
    expect(a.form).toBeUndefined();
    await t.store.open(60);
    expect(t.count(/workitemtypes\/[^/]+$/)).toBe(1);
    t.advance(2 * 60 * 1000);
    await t.store.open(60);
    expect(t.count(/workitemtypes\/[^/]+$/)).toBe(2);
  });

  it("an answer that is not a form leaves the plain list", async () => {
    const t = setup(listed, { typeForm: () => Promise.resolve("<nothing/>") });
    expect((await t.store.open(1)).form).toBeUndefined();
  });

  it("the inputs carry the clock the dates are relative to", async () => {
    const t = setup(listed);
    expect((await t.store.open(1)).now).toBe(t.now());
  });
});

describe("DetailsStore requirements (012 T049, R3)", () => {
  it("carries alwaysRequired, the type's fields and the process rules", async () => {
    const t = setup(listed);
    const r = (await t.store.open(1)).requirements;
    expect(r?.alwaysRequired).toEqual(["System.Title"]);
    expect(r?.typeFields).toEqual(["System.Title", "System.Description"]);
    expect(r?.rules).toHaveLength(1);
    expect(t.count(/\/rules$/)).toBe(1);
    expect(t.calls.find((c) => c.url.pathname.endsWith("/rules"))!.url.pathname).toBe(
      "/o/_apis/work/processes/tpl/workitemtypes/Proc.Story/rules",
    );
  });

  it("the second open of the same type reads nothing more; a day later it reads again", async () => {
    const t = setup(listed);
    await t.store.open(1);
    await t.store.open(2);
    expect(t.count(/workitemtypes\/[^/]+\/fields$/)).toBe(1);
    expect(t.count(/\/rules$/)).toBe(1);
    t.advance(24 * 60 * 60 * 1000 + 1);
    await t.store.open(1);
    expect(t.count(/workitemtypes\/[^/]+\/fields$/)).toBe(2);
    expect(t.count(/\/rules$/)).toBe(2);
  });

  it("a refused rules read still gives alwaysRequired, without rules", async () => {
    const t = setup(listed, {
      typeRules: () => Promise.reject(new Error("403")),
    });
    const r = (await t.store.open(1)).requirements;
    expect(r?.alwaysRequired).toEqual(["System.Title"]);
    expect(r?.rules).toBeUndefined();
  });

  it("a type the process model has no reference name for reads no rules", async () => {
    const t = setup({ ...listed, 10: { expanded: true } }, {});
    const r = (await t.store.open(10)).requirements;
    expect(r?.rules).toBeUndefined();
    expect(t.count(/\/rules$/)).toBe(0);
  });

  it("a failed fields read leaves requirements absent", async () => {
    const t = setup(listed, {
      typeFields: () => Promise.reject(new Error("500")),
    });
    expect((await t.store.open(1)).requirements).toBeUndefined();
  });
});

describe("DetailsStore.moveState (012 US2, FR-019, R1)", () => {
  const answer = (state: string): UpdateStateResult => ({
    ok: true,
    item: {
      id: 1,
      rev: 2,
      url: "",
      fields: { ...world.get(1)!.fields, "System.State": state },
    },
  });
  const stateOf = (i: DetailsInputs | undefined) => i?.item?.fields["System.State"];

  function writer(result: () => Promise<UpdateStateResult>) {
    const writeState = vi.fn<NonNullable<DetailsDeps["writeState"]>>(result);
    const written = vi.fn<(item: WorkItem) => void>();
    return { writeState, written };
  }

  it("shows the state at once, writes once, and the answer becomes the item without a read", async () => {
    let finish!: (r: UpdateStateResult) => void;
    const w = writer(() => new Promise((res) => (finish = res)));
    const t = setup(listed, w);
    await t.store.open(1);
    const reads = t.batches();
    const seen: DetailsInputs[] = [];
    t.store.onDidChange((u) => seen.push(u.inputs));
    const done = t.store.moveState(1, "Closed", 1);
    await vi.waitFor(() => expect(w.writeState).toHaveBeenCalled());
    expect(seen).toHaveLength(1);
    expect(seen[0]!.pending).toEqual({ kind: "state", to: "Closed" });
    expect(stateOf(seen[0])).toBe("Closed");
    expect(seen[0]!.error).toBeUndefined();
    finish(answer("Closed"));
    await done;
    expect(w.writeState).toHaveBeenCalledTimes(1);
    expect(w.writeState).toHaveBeenCalledWith(ORG, "P", 1, 1, "Closed");
    expect(seen).toHaveLength(2);
    expect(seen[1]!.pending).toBeUndefined();
    expect(seen[1]!.item?.rev).toBe(2);
    expect(stateOf(seen[1])).toBe("Closed");
    expect(seen[1]!.linked.map((l) => l.id)).toEqual([2, 10]); // relations kept
    expect(t.batches()).toBe(reads);
    expect(w.written).toHaveBeenCalledTimes(1);
    expect(w.written.mock.calls[0]![0]).toMatchObject({ id: 1, rev: 2 });
  });

  it("a refusal restores the previous item and sets the error", async () => {
    const w = writer(() =>
      Promise.resolve({ ok: false, error: { kind: "refused", message: "no" } }),
    );
    const t = setup(listed, w);
    await t.store.open(1);
    await t.store.moveState(1, "Closed", 1);
    const now = t.store.inputs(1);
    expect(stateOf(now)).toBe("Active");
    expect(now?.pending).toBeUndefined();
    expect(now?.error).toEqual({ kind: "refused", message: "no" });
    expect(w.written).not.toHaveBeenCalled();
  });

  it("a conflict restores the item; a Reload (refresh) clears the error", async () => {
    const w = writer(() => Promise.resolve({ ok: false, error: { kind: "conflict" } }));
    const t = setup(listed, w);
    await t.store.open(1);
    await t.store.moveState(1, "Closed", 1);
    expect(t.store.inputs(1)?.error).toEqual({ kind: "conflict" });
    await t.store.refresh([1]);
    expect(t.store.inputs(1)?.error).toBeUndefined();
    await t.store.moveState(1, "Closed", 1);
    await t.store.open(1);
    expect(t.store.inputs(1)?.error).toBeUndefined();
  });

  it("a thrown failure restores the item and says it was refused", async () => {
    const w = writer(() => Promise.reject(new Error("offline")));
    const t = setup(listed, w);
    await t.store.open(1);
    await t.store.moveState(1, "Closed", 1);
    expect(stateOf(t.store.inputs(1))).toBe("Active");
    expect(t.store.inputs(1)?.error).toEqual({
      kind: "refused",
      message: "offline",
    });
    expect(t.store.inputs(1)?.pending).toBeUndefined();
  });

  it("a second move while one is in flight is ignored", async () => {
    let finish!: (r: UpdateStateResult) => void;
    const w = writer(() => new Promise((res) => (finish = res)));
    const t = setup(listed, w);
    await t.store.open(1);
    const first = t.store.moveState(1, "Closed", 1);
    await vi.waitFor(() => expect(w.writeState).toHaveBeenCalled());
    await t.store.moveState(1, "Resolved", 1);
    finish(answer("Closed"));
    await first;
    expect(w.writeState).toHaveBeenCalledTimes(1);
    expect(stateOf(t.store.inputs(1))).toBe("Closed");
  });

  it("every change carries the id, so each panel on it draws again", async () => {
    const w = writer(() => Promise.resolve(answer("Closed")));
    const t = setup(listed, w);
    await t.store.open(1);
    const ids: number[] = [];
    t.store.onDidChange((u) => ids.push(u.id));
    await t.store.moveState(1, "Closed", 1);
    expect(ids).toEqual([1, 1]);
  });

  it("does nothing for an item it does not hold, or when signed out", async () => {
    const w = writer(() => Promise.resolve(answer("Closed")));
    const t = setup(listed, w);
    await t.store.moveState(99, "Closed", 1);
    const out = setup(listed, { ...w, connection: () => undefined });
    await out.store.moveState(1, "Closed", 1);
    expect(w.writeState).not.toHaveBeenCalled();
  });
});

describe("DetailsStore facts of the sidebar (012 US3)", () => {
  const card = {
    id: 1,
    title: "One",
    branchRefs: [],
    pullRequestRefs: [],
  } as never;
  const mk = (n: number) => ({
    branchFacts: { exists: { status: "unknown" }, n } as never,
    prFacts: {
      mine: { status: "unknown" },
      linked: { status: "unknown" },
    } as never,
  });

  it("a listed item carries the card, the branch facts and the PR facts; another item none", async () => {
    let facts = mk(1);
    const t = setup(listed, {
      card: (id: number) => (id === 1 ? card : undefined),
      facts: () => facts,
    });
    const listedInputs = await t.store.open(1);
    expect(listedInputs.card).toBe(card);
    expect(listedInputs.branchFacts).toBe(facts.branchFacts);
    expect(listedInputs.prFacts).toBe(facts.prFacts);
    expect((await t.store.open(3)).branchFacts).toBeUndefined();
  });

  it("factsChanged emits again only when the facts are other objects", async () => {
    let facts = mk(1);
    const t = setup(listed, {
      card: (id: number) => (id === 1 ? card : undefined),
      facts: () => facts,
    });
    await t.store.open(1);
    const seen: unknown[] = [];
    t.store.onDidChange((u) => seen.push(u.inputs.branchFacts));
    t.store.factsChanged();
    expect(seen).toHaveLength(0);
    facts = mk(2);
    t.store.factsChanged();
    expect(seen).toEqual([facts.branchFacts]);
    expect(t.store.inputs(1)?.branchFacts).toBe(facts.branchFacts);
  });
});
