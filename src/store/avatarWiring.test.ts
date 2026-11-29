import { describe, expect, it, vi } from "vitest";
import { sessionsEndedAccount, wireAvatarStore } from "./avatarWiring";

// Which events reach the store (016 T016): the order at sign-out and the quiet start-up (SC-002).

type Accounts = readonly { id: string }[] | Error;

function rig(initialMe?: string, account: string | null = "acc-1") {
  const log: string[] = [];
  let me = initialMe;
  let used: string | undefined = account ?? undefined;
  let available: Accounts = [{ id: "acc-1" }];
  const listeners = {
    connection: [] as (() => void)[],
    auth: [] as (() => void)[],
    sessions: [] as (() => void)[],
  };
  const reset = vi.fn(() => {
    log.push("reset");
    return Promise.resolve();
  });
  const report = vi.fn();
  wireAvatarStore({
    store: {
      connectionChanged: () => void log.push("connectionChanged"),
      reset,
    },
    onConnectionChange: (l) => (listeners.connection.push(l), { dispose: () => undefined }),
    onAuthChange: (l) => (listeners.auth.push(l), { dispose: () => undefined }),
    onSessionsChange: (l) => (listeners.sessions.push(l), { dispose: () => undefined }),
    usedAccount: () => used,
    availableAccounts: async () => {
      if (available instanceof Error) throw available;
      return available;
    },
    me: () => me,
    meChanged: () => void log.push("meChanged"),
    report,
  });
  return {
    log,
    reset,
    report,
    connection: (next?: string) => {
      me = next;
      listeners.connection.forEach((l) => l());
    },
    signIn: () => listeners.auth.forEach((l) => l()),
    sessions: async (next: { available?: Accounts; used?: string } = {}) => {
      if (next.available) available = next.available;
      if ("used" in next) used = next.used;
      listeners.sessions.forEach((l) => l());
      for (let i = 0; i < 10; i++) await Promise.resolve();
    },
  };
}

describe("wireAvatarStore", () => {
  it("a start-up with a cached connection only reports connection changes: never a reset", () => {
    const r = rig();
    r.connection(undefined); // loading
    r.connection("aad.me"); // ready
    r.connection("aad.me"); // a refresh of the same account
    expect(r.reset).not.toHaveBeenCalled();
    expect(r.log).toEqual([
      "connectionChanged",
      "connectionChanged",
      "meChanged",
      "connectionChanged",
    ]);
  });

  it("sign-out: the sign-in event resets first, the connection change follows and clears `me`", () => {
    const r = rig("aad.me");
    r.signIn(); // Auth.signOut fires onDidChange
    r.connection(undefined); // connection.refresh() ends in the signIn state
    expect(r.log).toEqual(["reset", "connectionChanged", "meChanged"]);
  });

  it("`me` known later makes the pages post it again, once", () => {
    const r = rig();
    r.connection("aad.me");
    r.connection("aad.me");
    expect(r.log.filter((x) => x === "meChanged")).toHaveLength(1);
  });

  it("a rejected reset is reported, never unhandled", async () => {
    const r = rig();
    r.reset.mockRejectedValueOnce(new Error("disk"));
    r.signIn();
    await Promise.resolve();
    await Promise.resolve();
    expect(r.report).toHaveBeenCalledWith(expect.objectContaining({ message: "disk" }));
  });
});

describe("sessions of the Microsoft provider (SC-002)", () => {
  it("a token renewal (same account still there) does not reset", async () => {
    const r = rig();
    await r.sessions();
    await r.sessions({ available: [{ id: "acc-2" }, { id: "acc-1" }] });
    expect(r.reset).not.toHaveBeenCalled();
  });

  it("the account the extension uses was removed: reset", async () => {
    const r = rig();
    await r.sessions({ available: [{ id: "acc-2" }] });
    expect(r.reset).toHaveBeenCalledTimes(1);
    await r.sessions({ available: [] });
    expect(r.reset).toHaveBeenCalledTimes(2);
  });

  it("a different account is in use now: reset", async () => {
    const r = rig();
    await r.sessions({ used: "acc-2", available: [{ id: "acc-1" }, { id: "acc-2" }] });
    expect(r.reset).toHaveBeenCalledTimes(1);
  });

  it("getAccounts failing is an unknown answer: no reset, no report", async () => {
    const r = rig();
    await r.sessions({ available: new Error("provider") });
    expect(r.reset).not.toHaveBeenCalled();
    expect(r.report).not.toHaveBeenCalled();
  });

  it("no account in use: nothing to protect, no reset", async () => {
    const r = rig(undefined, null);
    await r.sessions({ available: [] });
    expect(r.reset).not.toHaveBeenCalled();
  });

  it("the auth events (sign-in, sign-out, PAT) still reset whatever the sessions say", () => {
    const r = rig();
    r.signIn();
    expect(r.reset).toHaveBeenCalledTimes(1);
  });
});

describe("sessionsEndedAccount", () => {
  it("decides on the account used before, the one used now and the accounts listed", () => {
    expect(sessionsEndedAccount({ before: "a", now: "a", accounts: [{ id: "a" }] })).toBe(false);
    expect(sessionsEndedAccount({ before: "a", now: "a", accounts: [] })).toBe(true);
    expect(sessionsEndedAccount({ before: "a", now: "b", accounts: [{ id: "a" }] })).toBe(true);
    expect(sessionsEndedAccount({ before: "a", now: undefined, accounts: [{ id: "a" }] })).toBe(
      true,
    );
    expect(sessionsEndedAccount({ before: "a", now: "a", accounts: undefined })).toBe(false);
    expect(sessionsEndedAccount({ before: undefined, now: undefined, accounts: [] })).toBe(false);
  });
});

describe("the accounts answer after the connection refreshed", () => {
  it.each([
    [true, false],
    [false, true],
  ])("refreshed %s: refuse %s", async (refreshed, refuse) => {
    let answer: (a: Accounts) => void = () => undefined;
    const asked = new Promise<Accounts>((r) => (answer = r));
    let connection = (): void => undefined;
    let sessions = (): void => undefined;
    const reset = vi.fn(() => Promise.resolve());
    const none = { dispose: () => undefined };
    wireAvatarStore({
      store: { connectionChanged: () => undefined, reset },
      onConnectionChange: (l) => ((connection = l), none),
      onAuthChange: () => none,
      onSessionsChange: (l) => ((sessions = l), none),
      usedAccount: () => "acc-1",
      availableAccounts: async () => (await asked) as readonly { id: string }[],
      me: () => undefined,
      meChanged: () => undefined,
      report: () => undefined,
    });
    sessions();
    if (refreshed) connection();
    answer([]);
    for (let i = 0; i < 10; i++) await Promise.resolve();
    expect(reset).toHaveBeenCalledExactlyOnceWith({ refuse });
  });
});
