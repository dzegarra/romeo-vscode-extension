import { describe, expect, it } from "vitest";
import type { StructureHostMessage } from "../webview/structureProtocol";
import { StructurePanel, type StructurePanelLike } from "./structurePanel";

class FakePanel implements StructurePanelLike {
  visible = true;
  posted: StructureHostMessage[] = [];
  private received: ((m: unknown) => void)[] = [];
  readonly webview = {
    postMessage: (m: StructureHostMessage) => {
      this.posted.push(m);
      return true;
    },
    onDidReceiveMessage: (l: (m: unknown) => void) => {
      this.received.push(l);
      return { dispose: () => undefined };
    },
  };
  onDidChangeViewState = () => ({ dispose: () => undefined });
  onDidDispose = () => ({ dispose: () => undefined });
  reveal(): void {}
  dispose(): void {}
  send(m: unknown): void {
    for (const l of this.received) l(m);
  }
}

describe("StructurePanel (049 T007)", () => {
  it("answers ready with the connection, and routes validated messages", async () => {
    const fake = new FakePanel();
    const got: unknown[] = [];
    const panel = new StructurePanel({
      createPanel: () => fake,
      connection: () => ({ signedIn: true, project: "P" }),
      onMessage: (m) => got.push(m),
    });
    panel.open();
    fake.send({ type: "ready" });
    await Promise.resolve();
    expect(fake.posted).toContainEqual({ type: "connection", signedIn: true, project: "P" });
    expect(fake.posted).toContainEqual({ type: "settings", teamColours: true });
    fake.send({ type: "refresh" });
    fake.send({ type: "openLink", target: "teamAreas" }); // no teamId: dropped
    await Promise.resolve();
    expect(got).toEqual([{ type: "refresh" }]);
  });

  it("posts refreshing once the page is ready", async () => {
    const fake = new FakePanel();
    const panel = new StructurePanel({ createPanel: () => fake });
    panel.open();
    panel.setRefreshing(true);
    expect(fake.posted).toEqual([]);
    fake.send({ type: "ready" });
    await Promise.resolve();
    panel.setRefreshing(true);
    expect(fake.posted).toContainEqual({ type: "refreshing", on: true });
  });

  it("opens the address of a validated openLink with the host's opener", async () => {
    const fake = new FakePanel();
    const opened: string[] = [];
    const got: unknown[] = [];
    const panel = new StructurePanel({
      createPanel: () => fake,
      linkUrl: (target, teamId) => (teamId ? `${target}:${teamId}` : target),
      openExternal: (u) => opened.push(u),
      onMessage: (m) => got.push(m),
    });
    panel.open();
    fake.send({ type: "openLink", target: "projectAreas" });
    fake.send({ type: "openLink", target: "teamIterations", teamId: "g1" });
    fake.send({ type: "openLink", target: "teamIterations" }); // no teamId: dropped
    fake.send({ type: "openLink", target: "nope" });
    await Promise.resolve();
    expect(opened).toEqual(["projectAreas", "teamIterations:g1"]);
    expect(got).toEqual([]);
  });
});
