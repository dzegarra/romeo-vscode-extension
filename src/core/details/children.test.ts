import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS } from "../../../test/fixtures";
import { detailsInputsOf, itemsOf } from "../../../test/support/detailsFixtures";
import { typeInfo } from "../process/processModel";
import { stateInfo } from "../process/stateCategory";
import type { Relation } from "../links/model";
import { known } from "../sidebar/inputs";
import { AS_OF, pullRequest } from "../sidebar/testing/facts";
import { buildChildren } from "./children";

const rows = (slug: Parameters<typeof detailsInputsOf>[0], id: number) => {
  const i = detailsInputsOf(slug, id);
  return buildChildren(i.item!, i);
};

describe("buildChildren, children mode (012)", () => {
  it.each(PROJECT_SLUGS.filter((s) => !s.endsWith("custom")))(
    "%s: the child links, in id order, with type, title and state colour",
    (slug) => {
      for (const w of itemsOf(slug)) {
        const i = detailsInputsOf(slug, w.id);
        const m = buildChildren(i.item!, i);
        if (m.mode === "tasks") continue; // covered below
        const expected = (w.relations ?? [])
          .filter((r) => r.rel === "System.LinkTypes.Hierarchy-Forward")
          .map((r) => Number(r.url.split("/").pop()))
          .filter((id) => itemsOf(slug).some((x) => x.id === id))
          .sort((a, b) => a - b);
        expect(m.rows.map((r) => r.id)).toEqual(expected);
        for (const r of m.rows) {
          const c = i.linked.find((l) => l.id === r.id)!;
          expect(r).toMatchObject({
            type: c.type,
            title: c.title,
            state: c.state,
          });
          const color = stateInfo(i.process!, c.type, c.state)?.color;
          expect(r.stateColor).toBe(color ? `#${color}` : undefined);
          expect(r.category).toBe(stateInfo(i.process!, c.type, c.state)?.category);
          const t = typeInfo(i.process!, c.type);
          expect(r.typeColor).toBe(t?.color ? `#${t.color.replace(/^#/, "")}` : undefined);
          expect(r.typeIcon).toBe(t?.icon || undefined);
        }
      }
    },
  );

  it("an Epic lists its children of the next level", () => {
    for (const [slug, epic, nextType] of [
      ["basic", 1, "Issue"],
      ["agile", 10, "Feature"],
      ["scrum", 22, "Feature"],
      ["cmmi", 34, "Feature"],
    ] as const) {
      const m = rows(slug, epic);
      expect(m.rows.length).toBeGreaterThan(0);
      expect(m.rows.every((r) => r.type === nextType)).toBe(true);
    }
  });

  it("unreadable children are left out silently", () => {
    const i = detailsInputsOf("agile", 12);
    const m = buildChildren(i.item!, {
      ...i,
      linked: i.linked.filter((l) => l.id !== 13),
    });
    expect(m.rows.map((r) => r.id)).toEqual([14, 15, 21]);
    expect(m.mode).toBe("tasks");
  });

  it("assignee is the display name", () => {
    const i = detailsInputsOf("agile", 12);
    i.linked.find((l) => l.id === 15)!.assignee = { displayName: "Ana" };
    expect(buildChildren(i.item!, i).rows.find((r) => r.id === 15)?.assignee).toBe("Ana");
    expect(buildChildren(i.item!, i).rows.find((r) => r.id === 15)).not.toHaveProperty("personKey");
    i.linked.find((l) => l.id === 15)!.assignee = { displayName: "Ana", personKey: "aad.ana" };
    expect(buildChildren(i.item!, i).rows.find((r) => r.id === 15)?.personKey).toBe("aad.ana");
  });

  it("no children, no rows", () => {
    expect(rows("agile", 18).rows).toEqual([]);
  });

  it("the children mode has no Add task", () => {
    const m = rows("agile", 11);
    expect(m).toMatchObject({ mode: "children", canAddTask: false, taskTypes: [] });
    expect(m.taskType).toBeUndefined();
  });
});

describe("buildChildren, tasks mode (012/FR-014)", () => {
  it.each([
    ["basic", 2, ["Task"]],
    ["agile", 12, ["Task", "Bug"]],
    ["scrum", 24, ["Task"]],
    ["cmmi", 36, ["Task", "Bug"]],
  ] as const)(
    "%s: a requirement lists its tasks, with states, and can add one",
    (slug, id, types) => {
      const i = detailsInputsOf(slug, id);
      const m = buildChildren(i.item!, i);
      expect(m.mode).toBe("tasks");
      expect(m.canAddTask).toBe(true);
      expect(m.taskTypes).toEqual(types.length > 1 ? types : []);
      expect(m.taskType?.name).toBe(types[0]);
      expect(m.taskType?.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(m.rows.length).toBeGreaterThan(0);
      for (const r of m.rows) {
        expect(types).toContain(r.type);
        const linked = i.linked.find((l) => l.id === r.id)!;
        expect(r.states!.map((s) => s.name)).toEqual(
          typeInfo(i.process!, r.type)!
            .states.filter((s) => s.category !== "Removed" || s.name === linked.state)
            .map((s) => s.name),
        );
        expect(r.states!.filter((s) => s.current).map((s) => s.name)).toEqual([linked.state]);
      }
    },
  );

  it("a Bug is in tasks mode too", () => {
    const i = detailsInputsOf("agile", 20);
    expect(buildChildren(i.item!, i).mode).toBe("tasks");
  });

  it("a Task and a portfolio item stay in children mode", () => {
    expect(rows("agile", 13).mode).toBe("children");
    expect(rows("agile", 10).mode).toBe("children");
  });

  it("children mode when the team's task level is not known", () => {
    const i = detailsInputsOf("agile", 12);
    const { team: _team, ...rest } = i;
    expect(buildChildren(i.item!, rest).mode).toBe("children");
  });

  it("drops children that are not of a task type", () => {
    const i = detailsInputsOf("agile", 12);
    i.linked.find((l) => l.id === 14)!.type = "User Story";
    expect(buildChildren(i.item!, i).rows.map((r) => r.id)).toEqual([13, 15, 21]);
  });

  it("each task's moves follow FR-019 and carry the task id in the tooltip", () => {
    const i = detailsInputsOf("agile", 12);
    const row = buildChildren(i.item!, i).rows.find((r) => r.id === 13)!;
    const cur = row.state;
    for (const s of row.states!) {
      expect(s.tooltip).toBe(
        s.current ? `#13 is in ${s.name}` : `Move #13 from ${cur} to ${s.name}`,
      );
      expect(s.confirm).toBe(
        !s.current && (s.category === "Completed" || s.category === "Removed"),
      );
    }
    const always = buildChildren(i.item!, {
      ...i,
      settings: { ...i.settings, confirmStateMove: "always" },
    }).rows.find((r) => r.id === 13)!;
    expect(always.states!.filter((s) => s.confirm).length).toBe(always.states!.length - 1);
  });

  it("rev from the linked item; writing shows the pending state; refused is kept", () => {
    const i = detailsInputsOf("agile", 12);
    i.linked.find((l) => l.id === 13)!.rev = 7;
    const states = typeInfo(i.process!, "Task")!.states.map((s) => s.name);
    const target = states[states.length - 1]!;
    const m = buildChildren(i.item!, {
      ...i,
      taskPending: { 13: target },
      taskRefused: { 14: "Nope" },
    });
    const r13 = m.rows.find((r) => r.id === 13)!;
    expect(r13).toMatchObject({ rev: 7, writing: target, state: target });
    expect(r13.category).toBe(stateInfo(i.process!, "Task", target)?.category);
    expect(m.rows.find((r) => r.id === 14)).toMatchObject({ refused: "Nope" });
    expect(m.rows.find((r) => r.id === 14)!.writing).toBeUndefined();
    expect(m.rows.find((r) => r.id === 15)!.refused).toBeUndefined();
  });

  it("adding and addRefused come from the inputs", () => {
    const i = detailsInputsOf("basic", 2);
    expect(buildChildren(i.item!, i).adding).toBeUndefined();
    const adding = buildChildren(i.item!, { ...i, pending: { kind: "addTask", title: "New one" } });
    expect(adding.adding).toBe("New one");
    const refused = buildChildren(i.item!, {
      ...i,
      addRefused: { title: "New one", message: "Refused" },
    });
    expect(refused.addRefused).toEqual({ title: "New one", message: "Refused" });
  });
});

describe("buildChildren, task branches and pull requests (013 R6, FR-009)", () => {
  const link = (tail: string) => ({
    rel: "ArtifactLink",
    url: `vstfs:///Git/${tail}`,
    attributes: { name: "x" },
  });
  const branch = (repo: string, name: string) =>
    link(`Ref/proj%2F${repo}%2FGB${encodeURIComponent(name)}`);
  const pr = (repo: string, id: number) => link(`PullRequestId/proj%2F${repo}%2F${id}`);
  const withRelations = (id: number, relations: Relation[] | undefined, extra = {}) => {
    const i = detailsInputsOf("agile", 12, extra);
    const t = i.linked.find((l) => l.id === id)!;
    if (relations) t.relations = relations;
    return i;
  };
  const row = (i: ReturnType<typeof detailsInputsOf>, id: number) =>
    buildChildren(i.item!, i).rows.find((r) => r.id === id)!;
  const facts = {
    prFacts: {
      mine: known(
        [pullRequest({ repoId: "repo-1", repoName: "playground", id: 7, title: "Fix it" })],
        AS_OF,
      ),
      linked: known({}, AS_OF),
    },
  };

  it("branches use repo: branch when the repo name is known, else the branch", () => {
    const i = withRelations(
      13,
      [branch("repo-1", "feature/a"), branch("repo-9", "feature/b")],
      facts,
    );
    expect(row(i, 13).branches).toEqual(["playground: feature/a", "feature/b"]);
  });

  it("pull requests carry the title when the PR facts hold it", () => {
    const i = withRelations(13, [pr("repo-1", 7), pr("repo-1", 8)], facts);
    expect(row(i, 13).pullRequests).toEqual([{ id: 7, title: "Fix it" }, { id: 8 }]);
  });

  it("repeated links are listed once", () => {
    const i = withRelations(13, [
      branch("repo-1", "feature/a"),
      branch("repo-1", "feature/a"),
      pr("repo-1", 8),
      pr("repo-1", 8),
    ]);
    expect(row(i, 13).branches).toEqual(["feature/a"]);
    expect(row(i, 13).pullRequests).toEqual([{ id: 8 }]);
  });

  it("no such relations, or no relations loaded: neither field", () => {
    const none = withRelations(13, [{ rel: "System.LinkTypes.Hierarchy-Reverse", url: "x" }]);
    expect(row(none, 13)).not.toHaveProperty("branches");
    expect(row(none, 13)).not.toHaveProperty("pullRequests");
    const unloaded = withRelations(14, undefined);
    expect(row(unloaded, 14)).not.toHaveProperty("branches");
    expect(row(unloaded, 14)).not.toHaveProperty("pullRequests");
  });

  it("children mode: neither field", () => {
    const i = detailsInputsOf("agile", 10);
    for (const l of i.linked) l.relations = [branch("repo-1", "feature/a"), pr("repo-1", 8)];
    for (const r of buildChildren(i.item!, i).rows) {
      expect(r).not.toHaveProperty("branches");
      expect(r).not.toHaveProperty("pullRequests");
    }
  });
});
