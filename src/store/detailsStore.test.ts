import { describe, expect, it, vi } from "vitest";
import { makeGateway } from "../../test/support/fakeGateway";
import { readWorkItems } from "../azdo/batch";
import { DiskCache, type DiskStore } from "../azdo/diskCache";
import {
  imageAsDataUri,
  projectFields,
  typeFields,
  typeXmlForm,
  createChild,
  workItemUpdates,
  type UpdateStateResult,
} from "../azdo/endpoints/wit";
import { prBuilds } from "../azdo/endpoints/builds";
import {
  pullRequestById,
  pullRequestIterations,
  pullRequestThreads,
} from "../azdo/endpoints/pullRequests";
import { typeRules } from "../azdo/endpoints/process";
import { cardSettings } from "../azdo/endpoints/work";
import type { CreateChildResult } from "../azdo/endpoints/wit";
import { DEFAULT_DETAILS_SETTINGS, type DetailsInputs } from "../core/details/inputs";
import type { WorkItem } from "../core/myWork/model";
import type { TeamBacklogModel } from "../core/process/model";
import type { Connection } from "./connectionStore";
import { ProcessStore } from "./processStore";
import { fixtureGateway } from "../../test/support/processGateway";
import { DetailsStore, toLinked, type DetailsDeps } from "./detailsStore";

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
  // 200 belongs to another project of the organization.
  [200, wi(200, { "System.TeamProject": "Other" })],
  [60, wi(60, { "System.WorkItemType": "Broken" })],
  // 80 is a story with the task 81, which links a branch (013 US5).
  [80, wi(80, {}, [rel("System.LinkTypes.Hierarchy-Forward", 81)])],
  [
    81,
    wi(81, { "System.WorkItemType": "Task", "System.Parent": 80 }, [
      rel("System.LinkTypes.Hierarchy-Reverse", 80),
      { rel: "ArtifactLink", url: "vstfs:///Git/Ref/pid%2Frepo1%2FGBfeature%2Fa" },
    ]),
  ],
  // 70 links three PRs: 5 completed, 6 active, 7 unreadable.
  [
    70,
    wi(
      70,
      { "System.IterationPath": "P\\S1", "System.AreaPath": "P\\A" },
      [5, 6, 7].map((n) => ({
        rel: "ArtifactLink",
        url: `vstfs:///Git/PullRequestId/pid%2Frepo1%2F${n}`,
      })),
    ),
  ],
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
    if (path.endsWith("/updates")) return { body: { value: [{ id: 70, rev: 1, fields: {} }] } };
    if (path.endsWith("/_apis/build/builds")) return { body: { value: [{ id: 1 }] } };
    if (path.endsWith("/iterations") || path.endsWith("/threads")) return { body: { value: [] } };
    if (/\/_apis\/git\/pullrequests\/\d+$/.test(path)) {
      const n = Number(path.split("/").at(-1));
      if (n === 7) return { status: 404, body: { message: "gone" } };
      return {
        body: {
          pullRequestId: n,
          status: n === 5 ? "completed" : "active",
          repository: { id: "repo1", project: { name: "P" } },
        },
      };
    }
    if (path.endsWith("/workitems/$Task")) {
      const body = JSON.parse(init.body as string) as { path: string; value: unknown }[];
      const f = (n: string) => body.find((b) => b.path === `/fields/${n}`)?.value;
      return {
        body: {
          id: 500,
          rev: 1,
          url: "",
          fields: {
            "System.TeamProject": "P",
            "System.WorkItemType": "Task",
            "System.State": "To Do",
            "System.Title": f("System.Title"),
          },
        },
      };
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
    createChild: (org, project, type, fields, parentUrl) =>
      createChild(gateway, org, project, type, fields, parentUrl),
    me: () => ({ id: "me", displayName: "Me", uniqueName: "me@x" }),
    activity: {
      updates: (org, project, id) => workItemUpdates(gateway, org, project, id),
      pullRequest: (org, id) => pullRequestById(gateway, org, id),
      iterations: (org, repo, id) => pullRequestIterations(gateway, org, repo, id),
      threads: (org, repo, id) => pullRequestThreads(gateway, org, repo, id),
      builds: (org, project, id) => prBuilds(gateway, org, project, id),
    },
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

describe("DetailsStore.reload (012 FR-016)", () => {
  const held = { 1: { expanded: true }, 2: { expanded: false }, 10: { expanded: false } };

  it("reads a listed item and its linked items again, in one batch", async () => {
    const t = setup(held);
    await t.store.open(1);
    const before = t.calls.length;
    await t.store.reload(1);
    const reads = t.calls.slice(before).filter((c) => c.url.pathname.endsWith("/workitemsbatch"));
    expect(reads).toHaveLength(1);
  });

  it("gives the sidebar a held item that changed, and shows its new links", async () => {
    const written = vi.fn<(item: WorkItem) => void>();
    // The sidebar keeps its own copy: a change in Azure DevOps does not reach it by itself.
    const listed = new Map([1, 2, 10].map((id) => [id, world.get(id) as WorkItem]));
    const t = setup(held, {
      written,
      held: (id) => {
        const item = listed.get(id);
        return item && { item, expanded: id === 1 };
      },
    });
    await t.store.open(1);
    await t.store.reload(1);
    expect(written).not.toHaveBeenCalled();
    const old = world.get(1)!;
    const link = { rel: "ArtifactLink", url: "vstfs:///Git/Ref/pid%2Frepo1%2FGBfeature%2Fnew" };
    world.set(1, { ...old, rev: 2, relations: [...old.relations, link] });
    try {
      await t.store.reload(1);
    } finally {
      world.set(1, old);
    }
    expect(written).toHaveBeenCalledTimes(1);
    expect(written.mock.calls[0]![0]).toMatchObject({ id: 1, rev: 2 });
    expect(t.store.inputs(1)?.item?.relations).toContainEqual(link);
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

describe("DetailsStore.adopt (017 T007)", () => {
  it("a write made by the menu is the item now: panels draw it, the sidebar follows, nothing is read", async () => {
    const written = vi.fn<(item: WorkItem) => void>();
    const t = setup(listed, { written });
    await t.store.open(1);
    const reads = t.batches();
    const seen: DetailsInputs[] = [];
    t.store.onDidChange((u) => seen.push(u.inputs));
    await t.store.adopt({
      id: 1,
      rev: 9,
      url: "",
      fields: { ...world.get(1)!.fields, "System.State": "Closed" },
    });
    expect(seen.at(-1)?.item?.rev).toBe(9);
    expect(seen.at(-1)?.item?.fields["System.State"]).toBe("Closed");
    expect(seen.at(-1)?.linked.map((l) => l.id)).toEqual([2, 10]); // relations kept
    expect(written).toHaveBeenCalledWith(expect.objectContaining({ id: 1, rev: 9 }));
    expect(t.batches()).toBe(reads);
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

  it("calls moved with the item before and the PATCH answer (029 US2), and not on a refusal", async () => {
    const moved = vi.fn();
    const w = writer(() => Promise.resolve(answer("Closed")));
    const t = setup(listed, { ...w, moved });
    await t.store.open(1);
    await t.store.moveState(1, "Closed", 1);
    expect(moved).toHaveBeenCalledTimes(1);
    expect(moved.mock.calls[0]![0].fields["System.State"]).toBe("Active");
    expect(moved.mock.calls[0]![1]).toMatchObject({ id: 1, rev: 2 });
    const refused = vi.fn();
    const r = writer(() =>
      Promise.resolve({ ok: false, error: { kind: "refused", message: "no" } }),
    );
    const t2 = setup(listed, { ...r, moved: refused });
    await t2.store.open(1);
    await t2.store.moveState(1, "Closed", 1);
    expect(refused).not.toHaveBeenCalled();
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
    expect(now?.error).toEqual({ kind: "refused", message: "no", to: "Closed" });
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
      to: "Closed",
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

describe("DetailsStore.addTask (012 US5, FR-014, API-WI-18)", () => {
  const backlog = {
    levels: [
      { id: "Microsoft.RequirementCategory", kind: "requirement", types: ["Story"] },
      { id: "Microsoft.TaskCategory", kind: "task", types: ["Task", "Chore"] },
    ],
  } as unknown as TeamBacklogModel;
  const team = { followedTeam: () => Promise.resolve({ team: "T", backlog }) };
  const writes = (t: ReturnType<typeof setup>) =>
    t.calls.filter((c) => c.init.method === "POST" && /workitems\/\$/.test(c.url.pathname));

  it("writes once, shows it pending, then adds the answer to the parent's children and the sidebar", async () => {
    const childAdded = vi.fn<(p: WorkItem, c: WorkItem) => void>();
    const t = setup(listed, { ...team, childAdded });
    await t.store.open(1);
    const reads = t.batches();
    const seen: DetailsInputs[] = [];
    t.store.onDidChange((u) => seen.push(u.inputs));
    await t.store.addTask(1, "  Write docs ");
    expect(seen[0]!.pending).toEqual({ kind: "addTask", title: "Write docs" });
    expect(seen[0]!.item?.fields["System.State"]).toBe("Active"); // the state is not touched
    expect(writes(t)).toHaveLength(1);
    const call = writes(t)[0]!;
    expect(call.url.pathname).toMatch(/\/\$Task$/); // the first task-level type
    const body = JSON.parse(call.init.body as string) as { path: string; value: unknown }[];
    expect(body.find((b) => b.path === "/fields/System.AssignedTo")?.value).toBe("me@x");
    expect(body.find((b) => b.path === "/fields/System.Title")?.value).toBe("Write docs");
    const last = t.store.inputs(1)!;
    expect(last.pending).toBeUndefined();
    expect(last.addRefused).toBeUndefined();
    expect(last.item?.rev).toBe(1); // the parent's revision does not change
    expect(last.linked.map((l) => l.id)).toEqual([2, 10, 500]);
    expect(last.linked.find((l) => l.id === 500)).toMatchObject({
      title: "Write docs",
      type: "Task",
    });
    expect(t.batches()).toBe(reads); // no read after
    expect(childAdded).toHaveBeenCalledTimes(1);
    const [parent, child] = childAdded.mock.calls[0]!;
    expect(parent.id).toBe(1);
    expect(parent.relations?.some((r) => r.url.endsWith("/workItems/500"))).toBe(true);
    expect(child.id).toBe(500);
  });

  it("uses the task type the page chose", async () => {
    const t = setup(listed, team);
    await t.store.open(1);
    await t.store.addTask(1, "x", "Chore");
    expect(writes(t)[0]!.url.pathname).toMatch(/\/\$Chore$/);
  });

  it("a refusal sets addRefused and the next attempt clears it", async () => {
    let answer: CreateChildResult = { ok: false, error: { kind: "refused", message: "Rule x" } };
    const t = setup(listed, { ...team, createChild: () => Promise.resolve(answer) });
    await t.store.open(1);
    await t.store.addTask(1, "Try");
    expect(t.store.inputs(1)?.addRefused).toEqual({ title: "Try", message: "Rule x" });
    expect(t.store.inputs(1)?.pending).toBeUndefined();
    expect(t.store.inputs(1)?.linked.map((l) => l.id)).toEqual([2, 10]);
    const seen: DetailsInputs[] = [];
    t.store.onDidChange((u) => seen.push(u.inputs));
    answer = { ok: false, error: { kind: "refused", message: "Rule y" } };
    await t.store.addTask(1, "Try");
    expect(seen[0]!.addRefused).toBeUndefined();
    expect(t.store.inputs(1)?.addRefused?.message).toBe("Rule y");
  });

  it("a thrown failure is a refusal too", async () => {
    const t = setup(listed, { ...team, createChild: () => Promise.reject(new Error("offline")) });
    await t.store.open(1);
    await t.store.addTask(1, "Try");
    expect(t.store.inputs(1)?.addRefused).toEqual({ title: "Try", message: "offline" });
  });

  it("a second add while one is in flight is ignored", async () => {
    let finish!: (r: CreateChildResult) => void;
    const create = vi.fn(() => new Promise<CreateChildResult>((res) => (finish = res)));
    const t = setup(listed, { ...team, createChild: create });
    await t.store.open(1);
    const first = t.store.addTask(1, "One");
    await vi.waitFor(() => expect(create).toHaveBeenCalled());
    await t.store.addTask(1, "Two");
    finish({ ok: false, error: { kind: "refused", message: "no" } });
    await first;
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("does nothing when signed out or the item is not held", async () => {
    const create = vi.fn();
    const t = setup(listed, { ...team, createChild: create });
    await t.store.addTask(99, "x");
    const out = setup(listed, { ...team, createChild: create, connection: () => undefined });
    await out.store.addTask(1, "x");
    expect(create).not.toHaveBeenCalled();
  });
});

describe("DetailsStore: a task's state move in its parent's panel (012 US5)", () => {
  const answer: UpdateStateResult = {
    ok: true,
    item: { id: 2, rev: 2, url: "", fields: { ...world.get(2)!.fields, "System.State": "Closed" } },
  };

  it("the parent's inputs carry taskPending, then the task's new state; the write goes once", async () => {
    let finish!: (r: UpdateStateResult) => void;
    const writeState = vi.fn(() => new Promise<UpdateStateResult>((res) => (finish = res)));
    const written = vi.fn();
    const t = setup(listed, { writeState, written });
    await t.store.open(1);
    const seen: DetailsInputs[] = [];
    t.store.onDidChange((u) => u.id === 1 && seen.push(u.inputs));
    const done = t.store.moveState(2, "Closed", 1);
    await vi.waitFor(() => expect(writeState).toHaveBeenCalled());
    expect(seen.at(-1)?.taskPending).toEqual({ 2: "Closed" });
    expect(t.store.inputs(2)).toBeUndefined(); // the task has no panel: nothing emitted for it
    finish(answer);
    await done;
    expect(writeState).toHaveBeenCalledWith(ORG, "P", 2, 1, "Closed");
    expect(seen.at(-1)?.taskPending).toBeUndefined();
    expect(seen.at(-1)?.linked.find((l) => l.id === 2)?.rev).toBe(2);
    expect(written).toHaveBeenCalledTimes(1);
  });

  it("a refusal shows taskRefused on the parent until its next read", async () => {
    const writeState = vi.fn(() =>
      Promise.resolve<UpdateStateResult>({ ok: false, error: { kind: "refused", message: "No" } }),
    );
    const t = setup(listed, { writeState });
    await t.store.open(1);
    await t.store.moveState(2, "Closed", 1);
    expect(t.store.inputs(1)?.taskRefused).toEqual({ 2: "No" });
    await t.store.refresh([1]);
    expect(t.store.inputs(1)?.taskRefused).toBeUndefined();
  });
});

describe("DetailsStore: the relations of a task (013 US5, R6)", () => {
  const backlog = {
    levels: [
      { id: "Microsoft.RequirementCategory", kind: "requirement", types: ["Story"] },
      { id: "Microsoft.TaskCategory", kind: "task", types: ["Task"] },
    ],
  } as unknown as TeamBacklogModel;
  const held = { 80: { expanded: true }, 81: { expanded: false } };
  /** The sidebar holds the task without its relations. */
  const bare = (id: number) => {
    const w = world.get(id)!;
    return {
      item: {
        id,
        rev: 1,
        fields: w.fields,
        ...(id === 80 ? { relations: w.relations } : {}),
      } as WorkItem,
      expanded: id === 80,
    };
  };
  const heldBare: Partial<DetailsDeps> = {
    held: (id) => (id in held ? bare(id) : undefined),
  };

  it("a task held without relations is read with them, in one batch", async () => {
    const t = setup(held, {
      ...heldBare,
      followedTeam: () => Promise.resolve({ team: "T", backlog }),
    });
    const inputs = await t.store.open(80);
    expect(t.batches()).toBe(1);
    const batch = JSON.parse(
      t.calls.find((c) => /workitemsbatch/.test(c.url.pathname))!.init.body as string,
    ) as { ids: number[]; $expand?: string };
    expect(batch.ids).toEqual([81]);
    expect(batch.$expand).toBe("relations");
    const task = inputs.linked.find((l) => l.id === 81);
    expect(task?.relations?.map((r) => r.rel)).toEqual([
      "System.LinkTypes.Hierarchy-Reverse",
      "ArtifactLink",
    ]);
  });

  it("outside tasks mode the held task is not read", async () => {
    const t = setup(held, heldBare);
    const inputs = await t.store.open(80);
    expect(t.batches()).toBe(0);
    expect(inputs.linked.find((l) => l.id === 81)?.relations).toBeUndefined();
  });

  it("a task the sidebar does not hold costs the same one batch", async () => {
    const t = setup(
      { 80: { expanded: true } },
      {
        held: (id) => (id === 80 ? bare(80) : undefined),
        followedTeam: () => Promise.resolve({ team: "T", backlog }),
      },
    );
    const inputs = await t.store.open(80);
    expect(t.batches()).toBe(1);
    expect(inputs.linked.find((l) => l.id === 81)?.relations).toHaveLength(2);
  });
});

describe("DetailsStore.loadActivity (012 US5, FR-015, R10)", () => {
  const memory = (): DiskStore => {
    const m = new Map<string, { data: unknown; metadata: Record<string, never> }>();
    return {
      get: (k) => Promise.resolve(m.get(k)),
      put(k, data, metadata) {
        m.set(k, { data, metadata: metadata as Record<string, never> });
        return Promise.resolve();
      },
    };
  };
  const sinceOpen = (t: ReturnType<typeof setup>, before: number) => t.calls.slice(before);
  const paths = (cs: { url: URL }[]) => cs.map((c) => c.url.pathname);

  it("reads nothing before the first activityVisible (scenario 3)", async () => {
    const t = setup({ 70: { expanded: true } });
    const inputs = await t.store.open(70);
    expect(inputs.activity).toBeUndefined();
    expect(paths(t.calls).some((p) => /updates|pullrequests|builds/.test(p))).toBe(false);
  });

  it("loading first, then 1 request for the updates and 4 per readable PR; an unreadable PR is left out", async () => {
    const t = setup({ 70: { expanded: true } });
    await t.store.open(70);
    const before = t.calls.length;
    const seen: DetailsInputs[] = [];
    t.store.onDidChange((u) => seen.push(u.inputs));
    await t.store.loadActivity(70);
    expect(seen[0]!.activity).toEqual({ state: "loading", updates: [], pullRequests: [] });
    const ps = paths(sinceOpen(t, before));
    expect(ps.filter((p) => p.endsWith("/updates"))).toHaveLength(1);
    // PR 5 and 6: the PR + iterations + threads + builds; PR 7: the PR only (404).
    expect(ps).toHaveLength(1 + 4 + 4 + 1);
    const a = t.store.inputs(70)!.activity!;
    expect(a.state).toBe("ready");
    expect(a.updates).toHaveLength(1);
    expect(a.pullRequests.map((p) => p.pr["pullRequestId"])).toEqual([5, 6]);
    expect(a.pullRequests[0]).toMatchObject({ iterations: [], threads: [], builds: [{ id: 1 }] });
    expect(t.store.inputs(70)!.me).toMatchObject({ uniqueName: "me@x" });
  });

  it("is read once per item: a second activityVisible costs nothing", async () => {
    const t = setup({ 70: { expanded: true } });
    await t.store.open(70);
    await t.store.loadActivity(70);
    const n = t.calls.length;
    await t.store.loadActivity(70);
    expect(t.calls.length).toBe(n);
  });

  it("a part that cannot be read leaves that part out (builds refused)", async () => {
    const t = setup(
      { 70: { expanded: true } },
      {
        activity: {
          updates: () => Promise.reject(new Error("no")),
          pullRequest: (_o, id) =>
            Promise.resolve({ pullRequestId: id, status: "active", repository: { id: "r" } }),
          iterations: () => Promise.resolve([]),
          threads: () => Promise.reject(new Error("no")),
          builds: () => Promise.reject(new Error("no")),
        },
      },
    );
    await t.store.open(70);
    await t.store.loadActivity(70);
    const a = t.store.inputs(70)!.activity!;
    expect(a.updates).toEqual([]);
    expect(a.pullRequests[0]).toEqual({
      pr: { pullRequestId: 5, status: "active", repository: { id: "r" } },
      iterations: [],
    });
  });

  it("past updates and a completed PR's answers go to disk and are never read again; an active PR is read again after a cycle", async () => {
    const disk = memory();
    const first = setup({ 70: { expanded: true } }, {}, disk);
    await first.store.open(70);
    await first.store.loadActivity(70);
    await new Promise((r) => setTimeout(r, 0)); // writes are not awaited
    // A new store (a restart): only the active PR 6 and the unreadable PR 7 are asked.
    const again = setup({ 70: { expanded: true } }, {}, disk);
    await again.store.open(70);
    const before = again.calls.length;
    await again.store.loadActivity(70);
    const ps = paths(sinceOpen(again, before));
    expect(ps.some((p) => p.endsWith("/updates"))).toBe(false);
    expect(ps.filter((p) => p.endsWith("/pullrequests/5"))).toHaveLength(0);
    expect(ps.filter((p) => p.includes("/pullrequests/5/"))).toHaveLength(0);
    expect(ps.filter((p) => p.includes("pullrequests/6"))).toHaveLength(3); // PR + iterations + threads
    expect(ps.filter((p) => p.endsWith("/_apis/build/builds"))).toHaveLength(1);
    expect(again.store.inputs(70)!.activity!.pullRequests).toHaveLength(2);
  });

  it("an active PR's answers stay in memory until the next cycle (refresh) and are then read again", async () => {
    const t = setup({ 70: { expanded: true } });
    await t.store.open(70);
    await t.store.loadActivity(70);
    const prReads = () => paths(t.calls).filter((p) => p.endsWith("/pullrequests/6")).length;
    expect(prReads()).toBe(1);
    t.store.forget(70);
    await t.store.open(70);
    await t.store.loadActivity(70); // the same cycle: from memory
    expect(prReads()).toBe(1);
    await t.store.refresh([70]); // a new cycle: the activity that was read is read again
    expect(prReads()).toBe(2);
    expect(t.store.inputs(70)!.activity!.state).toBe("ready");
  });
});

describe("toLinked: the assignee's photo key (016 FR-003)", () => {
  const withAssignee = (assignee: unknown) =>
    toLinked({ id: 5, fields: { "System.AssignedTo": assignee } });
  it("takes the descriptor of the identity, never one from the name", () => {
    expect(withAssignee({ id: "u1", displayName: "Ana", descriptor: "aad.ana" }).assignee).toEqual({
      id: "u1",
      displayName: "Ana",
      personKey: "aad.ana",
    });
    expect(withAssignee({ id: "u1", displayName: "Ana" }).assignee).toEqual({
      id: "u1",
      displayName: "Ana",
    });
  });
});

describe("DetailsStore.recolor (014 T054)", () => {
  function recolorSetup() {
    const pg = fixtureGateway("agile");
    let setting: unknown;
    let clock = 0;
    const processes = new ProcessStore(
      pg.gateway,
      () => clock,
      () => setting,
    );
    const t = setup({}, { processes });
    const changes: number[] = [];
    t.store.onDidChange(({ id }) => changes.push(id));
    return {
      ...t,
      processCalls: pg.calls,
      changes,
      set: (v: unknown) => (setting = v),
      expire: () => (clock = 25 * 60 * 60 * 1000),
    };
  }
  const colorOf = (i: DetailsInputs | undefined, name: string) =>
    i?.process?.types.flatMap((t) => t.states).find((s) => s.name === name)?.color;

  it("recolors each open item by its own project, with no request; removing restores", async () => {
    const t = recolorSetup();
    await t.store.open(1);
    await t.store.open(200);
    const name = t.store.inputs(1)!.process!.types.flatMap((x) => x.states)[0]!.name;
    const original = colorOf(t.store.inputs(1), name);
    const requests = { d: t.calls.length, p: t.processCalls.length };
    t.changes.length = 0;

    t.expire(); // a stale cache must not matter
    t.set({ "o/other": { "*": { [name]: "#222222" } } });
    t.store.recolor();
    expect(colorOf(t.store.inputs(1), name)).toBe(original);
    expect(colorOf(t.store.inputs(200), name)).toBe("#222222");
    expect(t.changes).toEqual([200]);

    t.set({ "*": { "*": { [name]: "#333333" } } });
    t.store.recolor();
    expect(colorOf(t.store.inputs(1), name)).toBe("#333333");
    expect(colorOf(t.store.inputs(200), name)).toBe("#333333");

    t.set(undefined);
    t.store.recolor();
    expect(colorOf(t.store.inputs(1), name)).toBe(original);
    expect(colorOf(t.store.inputs(200), name)).toBe(original);
    expect({ d: t.calls.length, p: t.processCalls.length }).toEqual(requests);
  });

  it("an open that was composing when the setting changed emits the new colors", async () => {
    const t = recolorSetup();
    await t.store.open(1);
    const name = t.store.inputs(1)!.process!.types.flatMap((x) => x.states)[0]!.name;
    const opening = t.store.open(2); // reads the model before the change
    t.set({ "*": { "*": { [name]: "#444444" } } });
    await opening;
    expect(colorOf(t.store.inputs(2), name)).toBe("#444444");
  });
});
