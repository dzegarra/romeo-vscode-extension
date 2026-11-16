import { describe, expect, it } from "vitest";
import { makeGateway, sentBody } from "../../../test/support/fakeGateway";
import { createRef, deleteRef, refHead } from "./git";
import { addArtifactLink } from "./wit";

const ZEROS = "0".repeat(40);

describe("refHead", () => {
  it("compares the name exactly (the filter matches by prefix)", async () => {
    const { gateway, calls } = makeGateway([
      {
        body: {
          value: [
            { name: "refs/heads/feature/12-pay-extra", objectId: "bbb" },
            { name: "refs/heads/feature/12-pay", objectId: "aaa" },
          ],
        },
      },
    ]);
    expect(await refHead(gateway, "o", "r1", "feature/12-pay")).toBe("aaa");
    expect(calls[0]!.url.pathname).toBe("/o/_apis/git/repositories/r1/refs");
    expect(calls[0]!.url.searchParams.get("filter")).toBe("heads/feature/12-pay");
  });
  it("is undefined when only a longer branch matches", async () => {
    const { gateway } = makeGateway([
      { body: { value: [{ name: "refs/heads/feature/12-pay-extra", objectId: "bbb" }] } },
    ]);
    expect(await refHead(gateway, "o", "r1", "feature/12-pay")).toBeUndefined();
  });
});

describe("createRef", () => {
  it("posts the new ref at the commit (API-GIT-3)", async () => {
    const { gateway, calls } = makeGateway([
      { body: { value: [{ success: true, updateStatus: "succeeded" }] } },
    ]);
    expect(await createRef(gateway, "o", "r1", "a/b", "c0ffee")).toEqual({
      created: true,
      status: "succeeded",
    });
    expect(calls[0]!.init.method).toBe("POST");
    expect(sentBody(calls[0]!.init)).toEqual([
      { name: "refs/heads/a/b", oldObjectId: ZEROS, newObjectId: "c0ffee" },
    ]);
  });
  it("a name that exists answers 200 with success false: not created", async () => {
    const { gateway } = makeGateway([
      { body: { value: [{ success: false, updateStatus: "staleOldObjectId" }] } },
    ]);
    expect(await createRef(gateway, "o", "r1", "a", "c")).toEqual({
      created: false,
      status: "staleOldObjectId",
    });
  });
});

describe("deleteRef", () => {
  it("posts the head read just before and the zero id", async () => {
    const { gateway, calls } = makeGateway([
      { body: { value: [{ success: true, updateStatus: "succeeded" }] } },
    ]);
    expect(await deleteRef(gateway, "o", "r1", "a", "aaa")).toEqual({
      deleted: true,
      status: "succeeded",
    });
    expect(sentBody(calls[0]!.init)).toEqual([
      { name: "refs/heads/a", oldObjectId: "aaa", newObjectId: ZEROS },
    ]);
  });
  it("not a success is not deleted", async () => {
    const { gateway } = makeGateway([{ body: { value: [{ success: false }] } }]);
    expect((await deleteRef(gateway, "o", "r1", "a", "aaa")).deleted).toBe(false);
  });
});

describe("addArtifactLink (API-DEV-4)", () => {
  it("patches an add of the relation with the json-patch content type", async () => {
    const { gateway, calls } = makeGateway([{ body: { id: 16, rev: 18 } }]);
    expect(
      await addArtifactLink(gateway, "o", "My Agile Project", 16, "vstfs:///x", "Branch"),
    ).toEqual({
      linked: true,
    });
    expect(calls[0]!.url.pathname).toBe("/o/My%20Agile%20Project/_apis/wit/workitems/16");
    expect(calls[0]!.init.method).toBe("PATCH");
    expect(new Headers(calls[0]!.init.headers).get("Content-Type")).toBe(
      "application/json-patch+json",
    );
    expect(sentBody(calls[0]!.init)).toEqual([
      {
        op: "add",
        path: "/relations/-",
        value: { rel: "ArtifactLink", url: "vstfs:///x", attributes: { name: "Branch" } },
      },
    ]);
  });
  it("a link that exists is not an error", async () => {
    const { gateway } = makeGateway([
      {
        status: 400,
        body: { message: "Relation already exists.", typeKey: "RelationAlreadyExistsException" },
      },
    ]);
    expect(await addArtifactLink(gateway, "o", "p", 16, "u", "Branch")).toEqual({ linked: false });
  });
  it("another failure throws", async () => {
    const { gateway } = makeGateway([{ status: 403, body: { message: "no" } }]);
    await expect(addArtifactLink(gateway, "o", "p", 16, "u", "Branch")).rejects.toMatchObject({
      status: 403,
    });
  });
});
