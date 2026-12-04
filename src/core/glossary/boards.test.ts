import { describe, expect, it } from "vitest";
import { isErrorAnswer, loadFixture } from "../../../test/fixtures";
import { teamBacklogOf } from "../../../test/support/processFixtures";
import {
  buildBoardBlocks,
  failedTeamBlock,
  type BoardColumnInput,
  type BoardRead,
  type BoardRefInput,
} from "./boards";

interface RawBoard {
  columns: {
    name: string;
    columnType: string;
    isSplit?: boolean;
    stateMappings: Record<string, string>;
  }[];
}

const columnsOf = (path: string): BoardColumnInput[] =>
  loadFixture<RawBoard>(path).columns.map((c) => ({
    name: c.name,
    columnType: c.columnType,
    isSplit: c.isSplit === true,
    stateMappings: c.stateMappings,
  }));

describe("buildBoardBlocks (030/FR-007)", () => {
  const refs = loadFixture<{ value: BoardRefInput[] }>(
    "agile/glossary/boards-my-agile-project-team.json",
  ).value;
  const levels = teamBacklogOf("agile").levels;
  const reads: Record<string, BoardRead> = {};
  for (const [name, file] of [
    ["Features", "features"],
    ["Stories", "stories"],
    ["Epics", "epics"],
  ] as const) {
    const ref = refs.find((r) => r.name === name)!;
    reads[ref.id] = {
      ok: true,
      columns: columnsOf(`agile/glossary/board-my-agile-project-team-${file}.json`),
    };
  }

  it("leaves the hidden Epics level out and keeps the level order", () => {
    const blocks = buildBoardBlocks("My Agile project Team", levels, refs, reads);
    expect(blocks.map((b) => b.board)).toEqual(["Features", "Stories"]);
  });

  it("splits Doing / Done and maps the state per type", () => {
    const stories = buildBoardBlocks("T", levels, refs, reads).find((b) => b.board === "Stories")!;
    const active = stories.columns!.filter((c) => c.name === "Active" || c.name === "Code review");
    expect(active.map((c) => c.split)).toEqual([true, true]);
    expect(active[0]!.states).toEqual({ "User Story": "Active" });
    expect(stories.columns![0]!.kind).toBe("incoming");
    expect(stories.columns!.at(-1)!.kind).toBe("outgoing");
  });

  it("a failed read gives an error block for that board", () => {
    const failing = {
      ...reads,
      [refs.find((r) => r.name === "Features")!.id]: { ok: false } as const,
    };
    const blocks = buildBoardBlocks("T", levels, refs, failing);
    expect(blocks[0]).toEqual({ team: "T", board: "Features", error: true });
    expect(blocks[1]!.error).toBeUndefined();
  });

  it("a team whose board list fails (500 TF400499) is one error block", () => {
    const answer = loadFixture<unknown>("basic/glossary/boards-past-team-error.json");
    expect(isErrorAnswer(answer) && answer.$status).toBe(500);
    expect(failedTeamBlock("Past Team")).toEqual({ team: "Past Team", board: "", error: true });
  });

  it("the Custom process lists its boards in rank order whatever the answer order", () => {
    const customRefs = loadFixture<{ value: BoardRefInput[] }>(
      "agile-custom/glossary/boards-my-custom-project-team.json",
    ).value;
    const blocks = buildBoardBlocks(
      "T",
      teamBacklogOf("agile-custom").levels,
      customRefs,
      Object.fromEntries(customRefs.map((r) => [r.id, { ok: false } as BoardRead])),
    );
    expect(blocks.map((b) => b.board)).toEqual(["Features", "Work items"]);
  });
});
