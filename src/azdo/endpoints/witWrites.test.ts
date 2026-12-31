import { describe, expect, it } from "vitest";
import { isErrorAnswer, workItemUpdatesAnswer, writeAnswer } from "../../../test/fixtures";
import { makeGateway, sentBody } from "../../../test/support/fakeGateway";
import { parseDay } from "../../core/planner/dates";
import {
  addDependency,
  createChild,
  createItem,
  createIteration,
  deleteIteration,
  isNoIterationPermission,
  readIteration,
  updateAssignee,
  updateField,
  updateState,
  workItemUpdates,
  type WorkItemUpdate,
} from "./wit";

// Writes of spec 012 on the recorded answers (API-WI-16/17).

const fixture = (name: Parameters<typeof writeAnswer>[0]) => {
  const a = writeAnswer<Record<string, unknown>>(name);
  if (!isErrorAnswer(a)) return { status: 200, body: a };
  return { status: a.$status, body: a.$body };
};

describe("updateState (API-WI-16)", () => {
  it("patches exactly a test of the rev and a replace of the state (FR-020)", async () => {
    const { gateway, calls } = makeGateway([fixture("state-move-200")]);
    await updateState(gateway, "o", "My Project", 12, 3, "Done");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.init.method).toBe("PATCH");
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/wit/workitems/12");
    expect((calls[0]!.init.headers as Record<string, string>)["Content-Type"]).toBe(
      "application/json-patch+json",
    );
    expect(sentBody(calls[0]!.init)).toEqual([
      { op: "test", path: "/rev", value: 3 },
      { op: "replace", path: "/fields/System.State", value: "Done" },
    ]);
  });

  it("200 answers the item", async () => {
    const { gateway } = makeGateway([fixture("state-move-200")]);
    const r = await updateState(gateway, "o", "p", 12, 3, "Done");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.item.id).toBe(12);
      expect(r.item.rev).toBe(4);
      expect(r.item.fields["System.State"]).toBe("Done");
    }
  });

  it("412 is a conflict", async () => {
    const { gateway } = makeGateway([fixture("state-move-412")]);
    expect(await updateState(gateway, "o", "p", 12, 2, "Done")).toEqual({
      ok: false,
      error: { kind: "conflict" },
    });
  });

  it("400 RuleValidationException is refused with the first rule error", async () => {
    const { gateway } = makeGateway([fixture("rule-validation-400")]);
    expect(await updateState(gateway, "o", "p", 12, 3, "Done")).toEqual({
      ok: false,
      error: {
        kind: "refused",
        message: "TF401320: Rule Error for field Due Date. Error code: Required, InvalidEmpty.",
      },
    });
  });

  it("takes the first of several rule errors", async () => {
    const { gateway } = makeGateway([
      {
        status: 400,
        body: {
          message: "General",
          typeKey: "RuleValidationException",
          customProperties: {
            RuleValidationErrors: [{ errorMessage: "First" }, { errorMessage: "Second" }],
          },
        },
      },
    ]);
    const r = await updateState(gateway, "o", "p", 12, 3, "Done");
    expect(r).toEqual({ ok: false, error: { kind: "refused", message: "First" } });
  });

  it("a 400 without rule errors is refused with the body's message", async () => {
    const { gateway } = makeGateway([
      {
        status: 400,
        body: {
          message: "The field 'State' contains the value 'Bogus'",
          typeKey: "RuleValidationException",
        },
      },
    ]);
    const r = await updateState(gateway, "o", "p", 12, 3, "Bogus");
    expect(r).toEqual({
      ok: false,
      error: { kind: "refused", message: "The field 'State' contains the value 'Bogus'" },
    });
  });

  it("403 is refused with Azure DevOps' message", async () => {
    const { gateway } = makeGateway([
      {
        status: 403,
        body: { message: "TF400813: The user is not authorized to access this resource." },
      },
    ]);
    expect(await updateState(gateway, "o", "p", 12, 3, "Done")).toEqual({
      ok: false,
      error: {
        kind: "refused",
        message: "TF400813: The user is not authorized to access this resource.",
      },
    });
  });

  it("offline and sign-in failures still throw", async () => {
    const { gateway } = makeGateway([{ networkError: true }]);
    await expect(updateState(gateway, "o", "p", 12, 3, "Done")).rejects.toThrow();
  });
});

describe("createChild (API-WI-18)", () => {
  const fields = {
    title: "New task",
    assignedTo: "user-1@example.test",
    iterationPath: "Example project\\Sprint 1",
    areaPath: "Example project",
  };
  const parentUrl = "https://dev.azure.com/o/p-id/_apis/wit/workItems/12";

  it("posts title, assignee, iteration, area and the parent link, nothing else", async () => {
    const { gateway, calls } = makeGateway([fixture("child-create-200")]);
    await createChild(gateway, "o", "My Project", "Task", fields, parentUrl);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.init.method).toBe("POST");
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/wit/workitems/$Task");
    expect((calls[0]!.init.headers as Record<string, string>)["Content-Type"]).toBe(
      "application/json-patch+json",
    );
    expect(sentBody(calls[0]!.init)).toEqual([
      { op: "add", path: "/fields/System.Title", value: "New task" },
      { op: "add", path: "/fields/System.AssignedTo", value: "user-1@example.test" },
      { op: "add", path: "/fields/System.IterationPath", value: "Example project\\Sprint 1" },
      { op: "add", path: "/fields/System.AreaPath", value: "Example project" },
      {
        op: "add",
        path: "/relations/-",
        value: { rel: "System.LinkTypes.Hierarchy-Reverse", url: parentUrl },
      },
    ]);
  });

  it("200 answers the new item", async () => {
    const { gateway } = makeGateway([fixture("child-create-200")]);
    const r = await createChild(gateway, "o", "p", "Task", fields, parentUrl);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.item.id).toBe(13);
      expect(r.item.rev).toBe(1);
    }
  });

  it("400 RuleValidationException is refused with the first rule error", async () => {
    const { gateway } = makeGateway([fixture("rule-validation-400")]);
    expect(await createChild(gateway, "o", "p", "Task", fields, parentUrl)).toEqual({
      ok: false,
      error: {
        kind: "refused",
        message: "TF401320: Rule Error for field Due Date. Error code: Required, InvalidEmpty.",
      },
    });
  });

  it("403 is refused with Azure DevOps' message", async () => {
    const { gateway } = makeGateway([
      { status: 403, body: { message: "TF400813: The user is not authorized." } },
    ]);
    expect(await createChild(gateway, "o", "p", "Task", fields, parentUrl)).toEqual({
      ok: false,
      error: { kind: "refused", message: "TF400813: The user is not authorized." },
    });
  });

  it("offline failures still throw", async () => {
    const { gateway } = makeGateway([{ networkError: true }]);
    await expect(createChild(gateway, "o", "p", "Task", fields, parentUrl)).rejects.toThrow();
  });
});

describe("createItem (API-WI-28)", () => {
  const fields = { "System.Title": "Copy", "System.Tags": "a; b", "System.Description": undefined };
  const links = [
    {
      rel: "System.LinkTypes.Hierarchy-Reverse",
      url: "https://dev.azure.com/o/_apis/wit/workItems/12",
    },
    { rel: "System.LinkTypes.Related", url: "https://dev.azure.com/o/_apis/wit/workItems/14" },
  ];

  it("posts the given fields and every link in one patch", async () => {
    const { gateway, calls } = makeGateway([fixture("child-create-200")]);
    await createItem(gateway, "o", "My Project", "Some Type", fields, links);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.init.method).toBe("POST");
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/wit/workitems/$Some%20Type");
    expect((calls[0]!.init.headers as Record<string, string>)["Content-Type"]).toBe(
      "application/json-patch+json",
    );
    expect(sentBody(calls[0]!.init)).toEqual([
      { op: "add", path: "/fields/System.Title", value: "Copy" },
      { op: "add", path: "/fields/System.Tags", value: "a; b" },
      { op: "add", path: "/relations/-", value: links[0] },
      { op: "add", path: "/relations/-", value: links[1] },
    ]);
  });

  it("200 answers the id and rev", async () => {
    const { gateway } = makeGateway([fixture("child-create-200")]);
    expect(await createItem(gateway, "o", "p", "T", fields, links)).toEqual({
      ok: true,
      id: 13,
      rev: 1,
    });
  });

  it("a refusal carries Azure DevOps' message", async () => {
    const { gateway } = makeGateway([fixture("rule-validation-400")]);
    expect(await createItem(gateway, "o", "p", "T", fields, links)).toEqual({
      ok: false,
      error: {
        kind: "refused",
        message: "TF401320: Rule Error for field Due Date. Error code: Required, InvalidEmpty.",
      },
    });
  });

  it("offline failures still throw", async () => {
    const { gateway } = makeGateway([{ networkError: true }]);
    await expect(createItem(gateway, "o", "p", "T", fields, links)).rejects.toThrow();
  });
});

describe("workItemUpdates (API-WI-6)", () => {
  const page = (from: number, n: number): WorkItemUpdate[] =>
    Array.from({ length: n }, (_, i) => ({ id: from + i, rev: from + i }));

  it("reads the recorded updates in one request when the page is not full", async () => {
    const recorded = workItemUpdatesAnswer<{ value: WorkItemUpdate[] }>("agile");
    const { gateway, calls } = makeGateway([{ body: recorded }]);
    const out = await workItemUpdates(gateway, "o", "My Project", 75);
    expect(out).toEqual(recorded.value);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.init.method).toBe("GET");
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/wit/workItems/75/updates");
    expect(calls[0]!.url.searchParams.get("$top")).toBe("200");
    expect(calls[0]!.url.searchParams.get("$skip")).toBe("0");
  });

  it("pages with $skip while a page is full", async () => {
    const { gateway, calls } = makeGateway([
      { body: { count: 200, value: page(1, 200) } },
      { body: { count: 5, value: page(201, 5) } },
    ]);
    const out = await workItemUpdates(gateway, "o", "p", 75);
    expect(out).toHaveLength(205);
    expect(calls).toHaveLength(2);
    expect(calls[1]!.url.searchParams.get("$skip")).toBe("200");
  });

  it("asks once more after an exactly full last page and stops on an empty one", async () => {
    const { gateway, calls } = makeGateway([
      { body: { count: 200, value: page(1, 200) } },
      { body: { count: 0, value: [] } },
    ]);
    expect(await workItemUpdates(gateway, "o", "p", 75)).toHaveLength(200);
    expect(calls).toHaveLength(2);
  });
});

describe("updateAssignee (API-WI-20, API-WI-21)", () => {
  const item = { id: 12, rev: 4, fields: { "System.Title": "T" } };

  it("adds the name behind a test of the rev", async () => {
    const { gateway, calls } = makeGateway([{ status: 200, body: item }]);
    const r = await updateAssignee(gateway, "o", "My Project", 12, 3, "ann@example.com");
    expect(r).toEqual({ ok: true, item });
    expect(calls[0]!.init.method).toBe("PATCH");
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/wit/workitems/12");
    expect((calls[0]!.init.headers as Record<string, string>)["Content-Type"]).toBe(
      "application/json-patch+json",
    );
    expect(sentBody(calls[0]!.init)).toEqual([
      { op: "test", path: "/rev", value: 3 },
      { op: "add", path: "/fields/System.AssignedTo", value: "ann@example.com" },
    ]);
  });

  it("removes the field to unassign", async () => {
    const { gateway, calls } = makeGateway([{ status: 200, body: item }]);
    await updateAssignee(gateway, "o", "p", 12, 3, undefined);
    expect(sentBody(calls[0]!.init)).toEqual([
      { op: "test", path: "/rev", value: 3 },
      { op: "remove", path: "/fields/System.AssignedTo" },
    ]);
  });

  it("412 is a conflict", async () => {
    const { gateway } = makeGateway([
      {
        status: 412,
        body: {
          message: "VS403351: Test Operation for path /rev failed",
          typeKey: "TestPatchOperationFailedException",
        },
      },
    ]);
    expect(await updateAssignee(gateway, "o", "p", 12, 2, "x")).toEqual({
      ok: false,
      error: { kind: "conflict" },
    });
  });

  it("400 is refused with the message", async () => {
    const { gateway } = makeGateway([
      {
        status: 400,
        body: {
          message: "The identity value 'x' for field 'Assigned To' is an unknown identity.",
          typeKey: "WorkItemFieldInvalidException",
        },
      },
    ]);
    const r = await updateAssignee(gateway, "o", "p", 12, 3, "x");
    expect(r).toMatchObject({ ok: false, error: { kind: "refused" } });
  });
});

describe("addDependency (API-WI-22, API-WI-23)", () => {
  const item = { id: 12, rev: 4, fields: { "System.Title": "T" } };
  const rel = "System.LinkTypes.Dependency-Forward";
  const url = "https://example.test/o/_apis/wit/workItems/31";

  it("adds the relation behind a test of the rev", async () => {
    const { gateway, calls } = makeGateway([{ status: 200, body: item }]);
    const r = await addDependency(gateway, "o", "My Project", 12, 3, rel, url);
    expect(r).toEqual({ ok: true, item });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.init.method).toBe("PATCH");
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/wit/workitems/12");
    expect((calls[0]!.init.headers as Record<string, string>)["Content-Type"]).toBe(
      "application/json-patch+json",
    );
    expect(sentBody(calls[0]!.init)).toEqual([
      { op: "test", path: "/rev", value: 3 },
      { op: "add", path: "/relations/-", value: { rel, url } },
    ]);
  });

  it("412 is a conflict", async () => {
    const { gateway } = makeGateway([
      {
        status: 412,
        body: {
          message: "VS403351: Test Operation for path /rev failed",
          typeKey: "TestPatchOperationFailedException",
        },
      },
    ]);
    expect(await addDependency(gateway, "o", "p", 12, 2, rel, url)).toEqual({
      ok: false,
      error: { kind: "conflict" },
    });
  });

  it("a loop or an own id is refused with the server's message", async () => {
    const { gateway } = makeGateway([
      {
        status: 500,
        body: {
          message: "TF201035: Adding a Predecessor link would result in a circular relationship.",
          typeKey: "WorkItemLinkCircularException",
        },
      },
    ]);
    const r = await addDependency(gateway, "o", "p", 12, 3, rel, url);
    expect(r).toMatchObject({ ok: false, error: { kind: "refused" } });
  });
});

describe("updateField (API-WI-24)", () => {
  it("patches a test of the rev and a replace of the field", async () => {
    const { gateway, calls } = makeGateway([fixture("state-move-200")]);
    const r = await updateField(
      gateway,
      "o",
      "My Project",
      20,
      3,
      "Microsoft.VSTS.Build.IntegrationBuild",
      "20261204.1",
    );
    expect(r.ok).toBe(true);
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/wit/workitems/20");
    expect(sentBody(calls[0]!.init)).toEqual([
      { op: "test", path: "/rev", value: 3 },
      { op: "replace", path: "/fields/Microsoft.VSTS.Build.IntegrationBuild", value: "20261204.1" },
    ]);
  });

  it("undefined removes the field", async () => {
    const { gateway, calls } = makeGateway([fixture("state-move-200")]);
    await updateField(gateway, "o", "p", 20, 4, "Microsoft.VSTS.Build.IntegrationBuild", undefined);
    expect(sentBody(calls[0]!.init)).toEqual([
      { op: "test", path: "/rev", value: 4 },
      { op: "remove", path: "/fields/Microsoft.VSTS.Build.IntegrationBuild" },
    ]);
  });

  it("412 is a conflict", async () => {
    const { gateway } = makeGateway([fixture("state-move-412")]);
    expect(await updateField(gateway, "o", "p", 20, 2, "F", "v")).toEqual({
      ok: false,
      error: { kind: "conflict" },
    });
  });

  it("400 is refused with Azure DevOps' message", async () => {
    const { gateway } = makeGateway([
      {
        status: 400,
        body: {
          message: "TF51535: Cannot find field Custom.Nope.",
          typeKey: "WorkItemTrackingFieldDefinitionNotFoundException",
        },
      },
    ]);
    expect(await updateField(gateway, "o", "p", 20, 3, "Custom.Nope", "v")).toEqual({
      ok: false,
      error: { kind: "refused", message: "TF51535: Cannot find field Custom.Nope." },
    });
  });
});

describe("iteration nodes (API-TEAM-24)", () => {
  const base = "/o/My%20Project/_apis/wit/classificationnodes/Iterations";
  const node = { name: "Sprint 9", start: parseDay("2027-01-04")!, end: parseDay("2027-01-15")! };
  const created = {
    id: 7,
    identifier: "g1",
    name: "Sprint 9",
    path: "\\My Project\\Iteration\\Release 1\\Sprint 9",
    hasChildren: false,
  };
  const failure = (status: number, typeKey: string) => ({
    status,
    body: { message: typeKey, typeKey },
  });
  const missing = failure(404, "WorkItemTrackingTreeNodeNotFoundException");
  const denied = failure(404, "UnauthorizedAccessException");

  it("creates under the parent, without the project segment, with UTC midnights", async () => {
    const { gateway, calls } = makeGateway([{ status: 201, body: created }]);
    expect(
      await createIteration(gateway, "o", "My Project", "My Project\\Release 1", node),
    ).toEqual(created);
    expect(calls[0]!.init.method).toBe("POST");
    expect(calls[0]!.url.pathname).toBe(`${base}/Release%201`);
    expect(sentBody(calls[0]!.init)).toEqual({
      name: "Sprint 9",
      attributes: { startDate: "2027-01-04T00:00:00Z", finishDate: "2027-01-15T00:00:00Z" },
    });
  });

  it("creates right under the project's root", async () => {
    const { gateway, calls } = makeGateway([{ status: 201, body: created }]);
    await createIteration(gateway, "o", "My Project", "My Project", node);
    expect(calls[0]!.url.pathname).toBe(base);
  });

  it("keeps the typeKey of a refusal", async () => {
    for (const [status, typeKey] of [
      [409, "ClassificationNodeDuplicateNameException"],
      [404, "UnauthorizedAccessException"],
    ] as const) {
      const { gateway } = makeGateway([failure(status, typeKey)]);
      await expect(createIteration(gateway, "o", "p", "p", node)).rejects.toMatchObject({
        status,
        typeKey,
      });
    }
  });

  it("reads a node by path; a missing one is undefined", async () => {
    const a = makeGateway([{ body: created }]);
    expect(await readIteration(a.gateway, "o", "My Project", "My Project\\R 1\\S 9")).toEqual(
      created,
    );
    expect(a.calls[0]!.url.pathname).toBe(`${base}/R%201/S%209`);
    const b = makeGateway([missing]);
    expect(await readIteration(b.gateway, "o", "p", "p\\S")).toBeUndefined();
  });

  it("deletes without $reclassifyId; already gone is deleted: false", async () => {
    const a = makeGateway([{ status: 204 }]);
    expect(await deleteIteration(a.gateway, "o", "My Project", "My Project\\S 9")).toEqual({
      deleted: true,
    });
    expect(a.calls[0]!.init.method).toBe("DELETE");
    expect(a.calls[0]!.url.pathname).toBe(`${base}/S%209`);
    expect([...a.calls[0]!.url.searchParams.keys()]).toEqual(["api-version"]);
    const b = makeGateway([missing]);
    expect(await deleteIteration(b.gateway, "o", "p", "p\\S")).toEqual({ deleted: false });
  });

  it("does not take a permission 404 for a missing node", async () => {
    for (const call of [readIteration, deleteIteration]) {
      const { gateway } = makeGateway([denied]);
      const error = await call(gateway, "o", "p", "p\\S").catch((e: unknown) => e);
      expect(isNoIterationPermission(error)).toBe(true);
    }
  });
});
