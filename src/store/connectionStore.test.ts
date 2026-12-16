import { describe, expect, it } from "vitest";
import { makeGateway } from "../../test/support/fakeGateway";
import { ConnectionStore } from "./connectionStore";

const ME = {
  authenticatedUser: {
    id: "u1",
    providerDisplayName: "User 1",
    properties: { Account: { $value: "user-1@example.test" } },
  },
};
const PROJECT = {
  id: "p1",
  name: "My Agile Project",
  capabilities: {
    processTemplate: { templateTypeId: "adcc42ab-9882-485e-a3ed-7678f01f66bc" },
  },
};
const origin = [
  {
    name: "origin",
    fetchUrl: "https://dev.azure.com/example-org/My%20Agile%20Project/_git/r",
  },
];

function store(
  script: Parameters<typeof makeGateway>[0],
  opts: { usesPat?: boolean; settings?: object; remotes?: typeof origin } = {},
) {
  const g = makeGateway(script);
  let remoteCalls = 0;
  const s = new ConnectionStore({
    settings: () => opts.settings ?? {},
    remotes: () => {
      remoteCalls++;
      return Promise.resolve(opts.remotes ?? origin);
    },
    gateway: g.gateway,
    auth: { usesPat: () => Promise.resolve(opts.usesPat ?? false) },
  });
  return { s, g, remoteCalls: () => remoteCalls };
}

describe("connection store (001)", () => {
  it("ready from the remote, with Me", async () => {
    const { s } = store([{ body: ME }, { body: PROJECT }]);
    expect(await s.refresh()).toEqual({
      kind: "ready",
      connection: {
        org: "example-org",
        project: "My Agile Project",
        projectId: "p1",
        templateTypeId: "adcc42ab-9882-485e-a3ed-7678f01f66bc",
        source: "remote",
        auth: "microsoft",
      },
      me: {
        id: "u1",
        displayName: "User 1",
        uniqueName: "user-1@example.test",
      },
    });
  });

  it("keeps the process name when the project answers with one (API-ORG-2)", async () => {
    const named = {
      ...PROJECT,
      capabilities: {
        processTemplate: { ...PROJECT.capabilities.processTemplate, templateName: "Agile" },
      },
    };
    const { s } = store([{ body: ME }, { body: named }]);
    const state = await s.refresh();
    expect(state.kind === "ready" && state.connection.templateName).toBe("Agile");
  });

  it("Me carries subjectDescriptor when it is a person key, and none otherwise", async () => {
    for (const [sd, expected] of [
      ["aad.OTk4_-x", { subjectDescriptor: "aad.OTk4_-x" }],
      ["not a key", {}],
      [undefined, {}],
    ] as const) {
      const body = { authenticatedUser: { ...ME.authenticatedUser, subjectDescriptor: sd } };
      const { s } = store([{ body }, { body: PROJECT }]);
      const r = await s.refresh();
      expect(r.kind === "ready" && r.me).toEqual({
        id: "u1",
        displayName: "User 1",
        uniqueName: "user-1@example.test",
        ...expected,
      });
    }
  });

  it("a project switch sets loading before connecting; the same project does not", async () => {
    const g = makeGateway([{ body: ME }, { body: PROJECT }, { body: PROJECT }, { body: PROJECT }]);
    let settings: object = {
      organization: "example-org",
      project: "My Agile Project",
    };
    const s = new ConnectionStore({
      settings: () => settings,
      remotes: () => Promise.resolve([]),
      gateway: g.gateway,
      auth: { usesPat: () => Promise.resolve(false) },
    });
    await s.refresh();
    const kinds: string[] = [];
    s.onDidChange((st) => kinds.push(st.kind));
    await s.refresh();
    expect(kinds).toEqual(["ready"]);
    kinds.length = 0;
    settings = { organization: "EXAMPLE-ORG", project: "other project" };
    await s.refresh();
    expect(kinds).toEqual(["loading", "ready"]);
  });

  it("complete settings: git is not asked", async () => {
    const { s, remoteCalls } = store([{ body: ME }, { body: PROJECT }], {
      settings: { organization: "o", project: "p" },
    });
    await s.refresh();
    expect(remoteCalls()).toBe(0);
  });

  it("no remote and no settings → noProject, no request", async () => {
    const { s, g } = store([], { remotes: [] });
    expect((await s.refresh()).kind).toBe("noProject");
    expect(g.calls).toHaveLength(0);
  });

  it("connectionData once per session", async () => {
    const { s, g } = store([{ body: ME }, { body: PROJECT }, { body: PROJECT }]);
    await s.refresh();
    await s.refresh();
    expect(g.calls.map((c) => c.url.pathname)).toEqual([
      "/example-org/_apis/connectionData",
      "/example-org/_apis/projects/My%20Agile%20Project",
      "/example-org/_apis/projects/My%20Agile%20Project",
    ]);
  });

  it.each([
    [[{ status: 401 }, { status: 401 }], false, "signIn"],
    [[{ status: 401 }, { status: 401 }], true, "patRefused"],
    [
      [
        {
          status: 403,
          body: { typeKey: "AadUserStateException", message: "x" },
        },
      ],
      false,
      "identityNotAccepted",
    ],
    [
      [
        { body: ME },
        {
          status: 404,
          body: { message: "TF200016: The following project does not exist" },
        },
      ],
      false,
      "projectNotFound",
    ],
    [[{ networkError: true }], false, "offline"],
  ] as const)("failure %# → %s", async (script, usesPat, kind) => {
    const { s } = store([...script], { usesPat });
    expect((await s.refresh()).kind).toBe(kind);
  });

  it('records the requests under the feature "connection"', async () => {
    const { s, g } = store([{ body: ME }, { body: PROJECT }]);
    await s.refresh();
    expect(g.gateway.log.all().map((r) => r.feature)).toEqual(["connection", "connection"]);
  });
});
