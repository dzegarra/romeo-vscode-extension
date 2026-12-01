import { describe, expect, it } from "vitest";
import type { PageMessage } from "../../webview/protocol";
import { chipClickMessage, idClickMessage } from "./actions";

describe("card click messages (018 FR-008)", () => {
  it("the id and a task row open the Details panel", () => {
    const m: PageMessage = idClickMessage(67145);
    expect(m).toEqual({ type: "openDetails", id: 67145 });
  });

  it("a PR chip opens the pull request by its key", () => {
    const m: PageMessage = chipClickMessage({ repoId: "Repo-1", id: 12 });
    expect(m).toEqual({ type: "openPullRequest", key: "repo-1/12" });
  });
});
