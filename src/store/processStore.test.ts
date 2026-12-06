import { describe, expect, it } from "vitest";
import { projectFixture } from "../../test/fixtures";
import { fixtureGateway } from "../../test/support/processGateway";
import { makeGateway } from "../../test/support/fakeGateway";
import { ProcessStore } from "./processStore";

describe("process store (002/FR-011, SC-003)", () => {
  it("cold: 3 requests for one team; warm: 0", async () => {
    const p = projectFixture("agile");
    const { gateway, calls } = fixtureGateway("agile");
    const store = new ProcessStore(gateway);
    const ref = { org: "example-org", project: p.name, templateTypeId: p.templateTypeId };
    const team = await store.teamBacklog(ref, "Team C", undefined);
    expect(team?.levels.length).toBe(4);
    expect(calls).toHaveLength(3);
    await store.teamBacklog(ref, "Team C", undefined);
    await store.processModel(ref);
    expect(calls).toHaveLength(3);
    expect(
      gateway.log
        .all()
        .filter((r) => !r.fromCache)
        .every((r) => r.feature === "process model"),
    ).toBe(true);
    store.clear();
    await store.processModel(ref);
    expect(calls).toHaveLength(5);
  });

  it("applies the state colors on read: a change needs no request", async () => {
    const p = projectFixture("agile");
    const { gateway, calls } = fixtureGateway("agile");
    let setting: unknown;
    const store = new ProcessStore(gateway, Date.now, () => setting);
    const ref = { org: "example-org", project: p.name, templateTypeId: p.templateTypeId };
    const first = await store.processModel(ref);
    const state = first.types.find((t) => t.states.length)!.states[0]!;
    const original = state.color;
    expect(state.overridden).toBeUndefined();
    const requests = calls.length;
    setting = { "*": { "*": { [state.name]: "#123456" } } };
    const second = await store.processModel(ref);
    const changed = second.types.flatMap((t) => t.states).find((s) => s.name === state.name)!;
    expect(changed).toMatchObject({ color: "#123456", overridden: true });
    setting = undefined;
    const third = await store.processModel(ref);
    expect(third).toBe(first);
    expect(third.types.flatMap((t) => t.states).find((s) => s.name === state.name)?.color).toBe(
      original,
    );
    expect(calls).toHaveLength(requests);
  });

  it("recolor: follows the setting on a model it produced, with no request, even after the TTL", async () => {
    const p = projectFixture("agile");
    const { gateway, calls } = fixtureGateway("agile");
    let clock = 0;
    let setting: unknown;
    const store = new ProcessStore(
      gateway,
      () => clock,
      () => setting,
    );
    const ref = { org: "example-org", project: p.name, templateTypeId: p.templateTypeId };
    const first = await store.processModel(ref);
    const state = first.types.find((t) => t.states.length)!.states[0]!;
    const colorOf = (m: typeof first) =>
      m.types.flatMap((t) => t.states).find((s) => s.name === state.name)?.color;
    const original = colorOf(first);
    const requests = calls.length;
    clock = 25 * 60 * 60 * 1000; // the 24 h cache expired
    setting = { "*": { "*": { [state.name]: "#abcdef" } } };
    const red = store.recolor(first);
    expect(colorOf(red)).toBe("#abcdef");
    setting = { "*": { "*": { [state.name]: "#111111" } } };
    expect(colorOf(store.recolor(red))).toBe("#111111"); // never on top of an override
    setting = undefined;
    expect(colorOf(store.recolor(red))).toBe(original);
    expect(store.recolor(first)).toBe(first);
    const stranger = { types: [], bugTypes: [], hiddenTypes: [] };
    expect(store.recolor(stranger)).toBe(stranger);
    expect(calls).toHaveLength(requests);
  });

  it("a team with no area has no backlog model, without an error (API-TEAM-17)", async () => {
    const p = projectFixture("basic");
    const store = new ProcessStore(fixtureGateway("basic").gateway);
    await expect(
      store.teamBacklog(
        { org: "o", project: p.name, templateTypeId: p.templateTypeId },
        "Gap Team",
        undefined,
      ),
    ).resolves.toBeUndefined();
  });

  it("falls back to the project API when the process API is refused (T007)", async () => {
    const p = projectFixture("agile");
    const store = new ProcessStore(fixtureGateway("agile", { refuseProcessApi: true }).gateway);
    const model = await store.processModel({
      org: "o",
      project: p.name,
      templateTypeId: p.templateTypeId,
    });
    expect(model.types.length).toBeGreaterThan(3);
    expect(model.types.every((t) => t.states.length > 0)).toBe(true);
  });
});

describe("activity values (API-PROCX-27)", () => {
  const ref = { org: "o", project: "P", templateTypeId: "t" };
  const answer = {
    value: [
      { referenceName: "System.Title", alwaysRequired: true },
      {
        referenceName: "Microsoft.VSTS.Common.Activity",
        alwaysRequired: false,
        allowedValues: ["Design", "Development", "UI"],
      },
      { referenceName: "Microsoft.VSTS.Common.Discipline", allowedValues: [] },
    ],
  };

  it("reads the skill field's values once per project, then from the cache", async () => {
    const { gateway, calls } = makeGateway([{ body: answer }]);
    const store = new ProcessStore(gateway);
    const field = "Microsoft.VSTS.Common.Activity";
    expect(await store.activityValues(ref, "Task", field)).toEqual(["Design", "Development", "UI"]);
    expect(await store.activityValues(ref, "Task", field)).toHaveLength(3);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url.pathname).toBe("/o/P/_apis/wit/workitemtypes/Task/fields");
  });

  it("a field with no list (or a missing one) gives []", async () => {
    const { gateway } = makeGateway(() => ({ body: answer }));
    const store = new ProcessStore(gateway);
    expect(await store.activityValues(ref, "Task", "Microsoft.VSTS.Common.Discipline")).toEqual([]);
    expect(await store.activityValues(ref, "Task", "Nope")).toEqual([]);
  });
});
