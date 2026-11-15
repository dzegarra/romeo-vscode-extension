import { describe, expect, it, vi } from "vitest";
import type * as vscode from "vscode";
import { Auth, AZURE_DEVOPS_SCOPE, patSecretKey, tokenExpiry } from "./auth";

const NOW = 1_700_000_000_000;

function jwt(expMs: number): string {
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${part({ alg: "none" })}.${part({ exp: Math.floor(expMs / 1000) })}.sig`;
}

function setup(
  sessionFor: (
    opts: vscode.AuthenticationGetSessionOptions,
  ) => vscode.AuthenticationSession | undefined,
) {
  const store = new Map<string, unknown>();
  const secrets = new Map<string, string>();
  let clock = NOW;
  const getSession = vi.fn(
    (_p: string, _s: readonly string[], opts: vscode.AuthenticationGetSessionOptions) =>
      Promise.resolve(sessionFor(opts)),
  );
  const auth = new Auth({
    getSession,
    state: {
      get: <T>(k: string) => store.get(k) as T,
      update: (k: string, v: unknown) => {
        store.set(k, v);
        return Promise.resolve();
      },
    },
    secrets: {
      get: (k: string) => Promise.resolve(secrets.get(k)),
      store: (k: string, v: string) => {
        secrets.set(k, v);
        return Promise.resolve();
      },
      delete: (k: string) => {
        secrets.delete(k);
        return Promise.resolve();
      },
    },
    now: () => clock,
  });
  return { auth, getSession, store, secrets, tick: (ms: number) => (clock += ms) };
}

const session = (id: string, token: string): vscode.AuthenticationSession => ({
  id: "s-" + id,
  accessToken: token,
  account: { id, label: `${id}@example.test` },
  scopes: [AZURE_DEVOPS_SCOPE],
});

describe("auth (001/FR-007..FR-011)", () => {
  it("reads the expiry of a JWT", () => {
    expect(tokenExpiry(jwt(NOW + 3_600_000))).toBe(Math.floor((NOW + 3_600_000) / 1000) * 1000);
    expect(tokenExpiry("opaque")).toBeUndefined();
  });

  it("background requests are always silent, never createIfNone", async () => {
    const { auth, getSession } = setup(() => undefined);
    expect(await auth.authorization("o", { refresh: false })).toBeUndefined();
    expect(getSession).toHaveBeenCalledWith("microsoft", [AZURE_DEVOPS_SCOPE], { silent: true });
    expect(getSession.mock.calls.every((c) => c[2].createIfNone === undefined)).toBe(true);
  });

  it("reuses the token in memory until 5 minutes before it expires", async () => {
    const token = jwt(NOW + 20 * 60_000);
    const { auth, getSession, tick } = setup(() => session("a", token));
    expect(await auth.authorization("o", { refresh: false })).toBe(`Bearer ${token}`);
    tick(10 * 60_000);
    await auth.authorization("o", { refresh: false });
    expect(getSession).toHaveBeenCalledTimes(1);
    tick(6 * 60_000); // 4 minutes left
    await auth.authorization("o", { refresh: false });
    expect(getSession).toHaveBeenCalledTimes(2);
  });

  it("refresh drops the token in memory", async () => {
    const { auth, getSession } = setup(() => session("a", jwt(NOW + 3_600_000)));
    await auth.authorization("o", { refresh: false });
    await auth.authorization("o", { refresh: true });
    expect(getSession).toHaveBeenCalledTimes(2);
  });

  it("the remembered account is asked by name", async () => {
    const { auth, getSession } = setup((opts) =>
      opts.createIfNone ? session("chosen", "t1") : session("chosen", "t2"),
    );
    await auth.signIn();
    await auth.authorization("o", { refresh: false });
    expect(getSession.mock.calls[0]![2]).toEqual({
      createIfNone: true,
      clearSessionPreference: true,
    });
    expect(getSession.mock.calls[1]![2]).toEqual({
      silent: true,
      account: { id: "chosen", label: "chosen@example.test" },
    });
  });

  it("createIfNone only from signIn", async () => {
    const { auth, getSession } = setup(() => session("a", "t"));
    await auth.authorization("o", { refresh: true });
    await auth.authorization("o", { refresh: false });
    expect(getSession.mock.calls.filter((c) => c[2].createIfNone)).toHaveLength(0);
    await auth.signIn();
    expect(getSession.mock.calls.filter((c) => c[2].createIfNone)).toHaveLength(1);
  });

  it("a stored personal access token is used instead, as Basic auth (FR-011)", async () => {
    const { auth, getSession, secrets } = setup(() => session("a", "t"));
    await auth.storePat("Example-Org", "my-pat");
    expect(secrets.get(patSecretKey("example-org"))).toBe("my-pat");
    expect(await auth.authorization("example-org", { refresh: false })).toBe(
      "Basic " + Buffer.from(":my-pat").toString("base64"),
    );
    expect(getSession).not.toHaveBeenCalled();
    await auth.removePat("example-org");
    expect(await auth.authorization("example-org", { refresh: false })).toBe("Bearer t");
  });

  it("sign out forgets the account", async () => {
    const { auth, store } = setup(() => session("a", "t"));
    await auth.signIn();
    await auth.signOut();
    expect(store.get("ado.account")).toBeUndefined();
  });
});
