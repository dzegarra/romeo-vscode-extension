import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS } from "../../../test/fixtures";
import { detailsInputsOf, itemsOf } from "../../../test/support/detailsFixtures";
import { typeInfo } from "../process/processModel";
import { DEFAULT_DETAILS_SETTINGS } from "./inputs";
import { buildStateBar } from "./stateBar";

const bar = (...a: Parameters<typeof detailsInputsOf>) => {
  const i = detailsInputsOf(...a);
  return buildStateBar(i.item!, i);
};

describe("buildStateBar (012/FR-004)", () => {
  it.each(PROJECT_SLUGS)(
    "%s: the type's states in metadata order, the current one marked",
    (slug) => {
      for (const w of itemsOf(slug)) {
        const i = detailsInputsOf(slug, w.id);
        const info = typeInfo(i.process!, i.item!.type)!;
        const m = buildStateBar(i.item!, i);
        const expected = info.states
          .filter((s) => s.category !== "Removed" || s.name === i.item!.state)
          .map((s) => s.name);
        // A state the metadata lacks (a custom process) comes last, by name (scenario 5).
        if (!info.states.some((s) => s.name === i.item!.state)) expected.push(i.item!.state);
        expect(m.states.map((s) => s.name)).toEqual(expected);
        expect(m.states.filter((s) => s.current).map((s) => s.name)).toEqual([i.item!.state]);
        for (const s of m.states) {
          if (s.color) expect(s.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
          if (s.category === "Unknown") expect(s.color).toBeUndefined();
        }
      }
    },
  );

  it("Basic lists To Do, Doing, Done", () => {
    expect(bar("basic", 2).states.map((s) => s.name)).toEqual(["To Do", "Doing", "Done"]);
  });

  it("leaves Removed-category states out unless the item is in one", () => {
    const i = detailsInputsOf("agile", 12);
    const info = typeInfo(i.process!, i.item!.type)!;
    const removed = info.states.find((s) => s.category === "Removed");
    expect(removed).toBeDefined();
    expect(buildStateBar(i.item!, i).states.map((s) => s.name)).not.toContain(removed!.name);
    const inRemoved = { ...i.item!, state: removed!.name };
    const m = buildStateBar(inRemoved, i);
    expect(m.states.find((s) => s.current)?.name).toBe(removed!.name);
  });

  it("a state not in the metadata is listed by name with no colour", () => {
    const i = detailsInputsOf("agile", 12);
    const m = buildStateBar({ ...i.item!, state: "Weird" }, i);
    const last = m.states[m.states.length - 1]!;
    expect(last).toMatchObject({ name: "Weird", current: true });
    expect(last.color).toBeUndefined();
  });

  it("tooltip names the move", () => {
    const i = detailsInputsOf("agile", 12);
    const m = buildStateBar({ ...i.item!, state: "Active" }, i);
    expect(m.states.find((s) => s.name === "Resolved")?.tooltip).toBe(
      `Move #12 from Active to Resolved`,
    );
  });

  it("confirm follows the setting", () => {
    const i = detailsInputsOf("agile", 12);
    const item = { ...i.item!, state: "Active" };
    const flags = (mode: "never" | "completedOrRemoved" | "always") =>
      Object.fromEntries(
        buildStateBar(item, {
          ...i,
          settings: { ...DEFAULT_DETAILS_SETTINGS, confirmStateMove: mode },
        }).states.map((s) => [s.name, s.confirm]),
      );
    expect(Object.values(flags("never")).some(Boolean)).toBe(false);
    expect(flags("completedOrRemoved")).toMatchObject({
      Active: false,
      Resolved: false,
      Closed: true,
    });
    const always = flags("always");
    expect(always["Active"]).toBe(false);
    expect(always["Resolved"]).toBe(true);
  });

  describe.each(PROJECT_SLUGS)("confirmStateMove on %s (FR-019)", (slug) => {
    const setup = (mode: "never" | "completedOrRemoved" | "always") => {
      const base = detailsInputsOf(slug, itemsOf(slug)[0]!.id);
      const inputs = {
        ...base,
        settings: { ...DEFAULT_DETAILS_SETTINGS, confirmStateMove: mode },
      };
      return buildStateBar(inputs.item!, inputs).states;
    };

    it("never: no state asks", () => {
      expect(setup("never").every((s) => !s.confirm)).toBe(true);
    });

    it("completedOrRemoved: only the Completed and Removed categories ask", () => {
      const states = setup("completedOrRemoved");
      for (const s of states) {
        const expected = !s.current && (s.category === "Completed" || s.category === "Removed");
        expect(s.confirm, s.name).toBe(expected);
      }
    });

    it("always: every state but the current asks", () => {
      const states = setup("always");
      expect(states.filter((s) => s.confirm).length).toBe(states.length - 1);
      for (const s of states) expect(s.confirm, s.name).toBe(!s.current);
    });

    it("the current state is marked and never asks", () => {
      for (const mode of ["never", "completedOrRemoved", "always"] as const) {
        const current = setup(mode).filter((s) => s.current);
        expect(current).toHaveLength(1);
        expect(current[0]!.confirm).toBe(false);
      }
    });
  });

  it("a current state in a Completed category does not ask either", () => {
    const i = detailsInputsOf("agile", 12);
    const info = typeInfo(i.process!, i.item!.type)!;
    const done = info.states.find((s) => s.category === "Completed")!;
    const m = buildStateBar(
      { ...i.item!, state: done.name },
      {
        ...i,
        settings: {
          ...DEFAULT_DETAILS_SETTINGS,
          confirmStateMove: "completedOrRemoved",
        },
      },
    );
    expect(m.states.find((s) => s.current)).toMatchObject({
      name: done.name,
      confirm: false,
    });
  });

  it("no write, no refusal: writing, refused and conflict are absent", () => {
    const m = bar("agile", 12);
    expect(m.writing).toBeUndefined();
    expect(m.refused).toBeUndefined();
    expect(m.conflict).toBeUndefined();
  });

  it("a refusal carries Azure DevOps' message and no conflict", () => {
    const i = detailsInputsOf("agile", 12, {
      error: { kind: "refused", message: "Nope" },
    });
    const m = buildStateBar(i.item!, i);
    expect(m.refused).toBe("Nope");
    expect(m.conflict).toBeUndefined();
  });

  it("a refusal carries the target state of the move when known", () => {
    const i = detailsInputsOf("agile", 12, {
      error: { kind: "refused", message: "Nope", to: "Done" },
    });
    const m = buildStateBar(i.item!, i);
    expect(m.refusedTo).toBe("Done");
    const j = detailsInputsOf("agile", 12, { error: { kind: "refused", message: "Nope" } });
    expect(buildStateBar(j.item!, j).refusedTo).toBeUndefined();
  });

  it("a newer revision is a conflict, not a refusal", () => {
    const i = detailsInputsOf("agile", 12, { error: { kind: "conflict" } });
    const m = buildStateBar(i.item!, i);
    expect(m.conflict).toBe(true);
    expect(m.refused).toBeUndefined();
  });

  it("carries the write in flight and the last refusal", () => {
    const i = detailsInputsOf("agile", 12, {
      pending: { kind: "state", to: "Resolved" },
      error: { kind: "refused", message: "Nope" },
    });
    expect(buildStateBar(i.item!, i)).toMatchObject({
      writing: "Resolved",
      refused: "Nope",
    });
  });

  it("no process model: only the current state", () => {
    const { process: _p, ...i } = detailsInputsOf("agile", 12);
    expect(buildStateBar(i.item!, i).states).toHaveLength(1);
  });
});
