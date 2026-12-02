import { describe, expect, it } from "vitest";
import { TOKEN, makeGateway } from "../../test/support/fakeGateway";
import { AzdoError, isAzdoError } from "./errors";

const req = {
  org: "example-org",
  method: "GET" as const,
  path: "/_apis/connectionData",
  apiVersion: "7.1",
};

async function failure(p: Promise<unknown>): Promise<AzdoError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof AzdoError) return e;
    throw e;
  }
  throw new Error("expected a failure");
}

describe("gateway: auth and error classes (001/FR-013, FR-014)", () => {
  it("adds the auth header and the api-version", async () => {
    const { gateway, calls } = makeGateway([{ body: { ok: 1 } }]);
    await expect(gateway.json(req)).resolves.toEqual({ ok: 1 });
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers["Authorization"]).toBe(TOKEN);
    expect(calls[0]!.url.toString()).toBe(
      "https://dev.azure.com/example-org/_apis/connectionData?api-version=7.1",
    );
  });

  it("401: retries once with a fresh token, then SignInRequired", async () => {
    const { gateway, auth, calls } = makeGateway([{ status: 401 }, { status: 401 }]);
    const e = await failure(gateway.json(req));
    expect(e.kind).toBe("signInRequired");
    expect(auth.refreshes).toBe(1);
    expect(calls).toHaveLength(2);
  });

  it("401 then 200 after the fresh token succeeds", async () => {
    const { gateway } = makeGateway([{ status: 401 }, { body: { ok: 2 } }]);
    await expect(gateway.json(req)).resolves.toEqual({ ok: 2 });
  });

  it("203 (the sign-in page answered to a refused PAT) counts as 401", async () => {
    const { gateway } = makeGateway([
      { status: 203, body: "<html>" },
      { status: 203, body: "<html>" },
    ]);
    expect((await failure(gateway.json(req))).kind).toBe("signInRequired");
  });

  it("403 AadUserStateException → IdentityNotAccepted (API-ORG-4)", async () => {
    const { gateway } = makeGateway([
      {
        status: 403,
        body: {
          message:
            "Identity 1234 has not been materialized, please use interactive login over the browser first.",
          typeKey: "AadUserStateException",
        },
      },
    ]);
    expect((await failure(gateway.json(req))).kind).toBe("identityNotAccepted");
  });

  it("404 TF200016 → ProjectNotFound", async () => {
    const { gateway } = makeGateway([
      {
        status: 404,
        body: {
          message: "TF200016: The following project does not exist: Nope.",
          typeKey: "ProjectDoesNotExistException",
        },
      },
    ]);
    const e = await failure(gateway.json({ ...req, path: "/Nope/_apis/wit/wiql" }));
    expect(e.kind).toBe("projectNotFound");
  });

  it("network error → Offline", async () => {
    const { gateway } = makeGateway([{ networkError: true }]);
    expect((await failure(gateway.json(req))).kind).toBe("offline");
  });

  it("not signed in → SignInRequired with no request sent", async () => {
    const { gateway, calls } = makeGateway([], {
      auth: { authorization: () => Promise.resolve(undefined) },
    });
    expect(isAzdoError(await failure(gateway.json(req)), "signInRequired")).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it("no error text contains the token", async () => {
    const answers = [
      { status: 401 },
      { status: 401 },
      { status: 403, body: { message: "x", typeKey: "AadUserStateException" } },
      { status: 404, body: { message: "TF200016: x" } },
      { networkError: true },
      { status: 400, body: { message: "bad" } },
    ];
    const { gateway } = makeGateway(answers);
    for (let i = 0; i < 5; i++) {
      const e = await failure(gateway.json({ ...req, method: "POST", body: {} }));
      expect(`${e.message} ${e.stack ?? ""} ${JSON.stringify(e)}`).not.toContain("secret-token");
    }
  });
});

describe("gateway: request record host", () => {
  it("records the host of the request", async () => {
    const { gateway } = makeGateway([{ body: { ok: 1 } }]);
    await gateway.json(req);
    expect(gateway.log.all()[0]!.host).toBe("dev.azure.com");
  });
});
