// oxlint-disable unicorn/no-thenable -- `then` is the name of the dependency end (plan Data)
import { describe, expect, it, vi } from "vitest";
import type { LinkEdit, LinkItem } from "../core/planner/linkEdits";

vi.mock("vscode", () => ({ commands: { registerCommand: vi.fn() }, window: {} }));

const item = (id: number, from: number, extra: Partial<LinkItem> = {}): LinkItem => ({
  id,
  level: "requirement",
  open: true,
  predecessorIds: [],
  successorIds: [],
  from,
  to: from + 10,
  title: `T${String(id)}`,
  ...extra,
});

const items = [item(1, 20), item(2, 5)];
const ctx = (line: string, drawn: [number, number] = [1, 2]) => ({
  plannerLink: line,
  linkA: 1,
  linkB: 2,
  linkFrom: drawn[0],
  linkTo: drawn[1],
  planEditing: true,
});

async function run(
  action: "dependency" | "related" | "duplicate" | "delete",
  argument: unknown,
  opts: { editing?: boolean; pick?: number | undefined } = {},
) {
  const { plannerLinkCommand } = await import("./plannerLinks");
  const written: LinkEdit[] = [];
  const pick = vi.fn(async () => opts.pick);
  await plannerLinkCommand(
    {
      items: () => items,
      editing: () => opts.editing ?? true,
      write: async (e) => void written.push(e),
      pick,
    },
    action,
  )(argument);
  return { written, pick };
}

describe("planner link commands", () => {
  it("converts a Related line to a dependency in the picked direction (earlier sprint first)", async () => {
    const { written, pick } = await run("dependency", ctx("related"), { pick: 0 });
    expect(pick).toHaveBeenCalledOnce();
    expect(written).toEqual([
      {
        patched: 1,
        remove: { kind: "related", a: 1, b: 2 },
        add: { kind: "dependency", first: 2, then: 1 },
      },
    ]);
  });

  it("writes nothing when the pick list is cancelled", async () => {
    expect((await run("duplicate", ctx("dependency"), { pick: undefined })).written).toEqual([]);
  });

  it("converts a dependency to Related in one edit, without asking", async () => {
    const { written, pick } = await run("related", ctx("dependency"));
    expect(pick).not.toHaveBeenCalled();
    expect(written).toEqual([
      {
        patched: 2,
        remove: { kind: "dependency", first: 1, then: 2 },
        add: { kind: "related", a: 1, b: 2 },
      },
    ]);
  });

  it("deletes a link from one end", async () => {
    const { written } = await run("delete", ctx("dependency"));
    expect(written).toEqual([{ patched: 2, remove: { kind: "dependency", first: 1, then: 2 } }]);
  });

  it("does nothing when locked or run outside a link", async () => {
    expect((await run("delete", ctx("dependency"), { editing: false })).written).toEqual([]);
    expect((await run("delete", {})).written).toEqual([]);
    expect((await run("delete", undefined)).written).toEqual([]);
  });
});
