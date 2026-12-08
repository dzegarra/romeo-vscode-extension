import * as vscode from "vscode";
import type { CoverageSummary, RunModel } from "../core/ci/pipelines";
import type { BranchRunsStore, BranchSnapshot } from "../store/branchRunsStore";
import { branchWatchSettings, ciSettings, coverageThresholds, affectsCi } from "../vscode/settings";
import { branchAreasMessage, handleBranchMessage, type BranchAreasContext } from "./branchAreas";
import type { MenuFlagsMap } from "../core/menu/viewFlags";
import {
  isPageMessage,
  type HostMessage,
  type MissingSource,
  type PageMessage,
  type SidebarViewModel,
} from "../webview/protocol";
import type { AvatarLink, AvatarLinks } from "./avatarLinks";
import { shellHtml } from "./shell";
import { PageChannel, PATCH_VIEWS } from "./pageChannel";
import type { ViewMeasures } from "./viewMeasures";

// The sidebar webview host (004 T013; 010 T012: it posts the sidebar's view model): the HTML shell with the strict CSP of docs/architecture.md,
// the latest view model posted on every change, and the page's messages validated before use.
// It draws nothing itself.

export const MY_WORK_VIEW = "romeo-azdo.myWork";

/** What the areas need besides the store (024 T009); each part has a default read from the settings. */
export interface BranchAreasOptions {
  /** FR-016 per repository; default: `ci.showBranchStatus` of the workspace. */
  show?: (repositoryId: string) => boolean;
  userId?: () => string | undefined;
  isMine?: (pullRequestId: number) => boolean;
  details?: (snapshot: BranchSnapshot) => ReadonlyMap<number, RunModel> | undefined;
  coverage?: (snapshot: BranchSnapshot) => ReadonlyMap<number, CoverageSummary> | undefined;
}

export class MyWorkView implements vscode.WebviewViewProvider, vscode.Disposable {
  private view: vscode.WebviewView | undefined;
  private model: SidebarViewModel | undefined;
  /** What the host knows of each target (017 `menuFlags`), posted after the model. */
  private menuFlags: MenuFlagsMap | undefined;
  /** A reveal asked for before the page was ready: posted after the next state. */
  private pendingReveal: number | undefined;
  /** A tab asked for before the page was ready: posted after the next state. */
  private pendingTab: "now" | "work" | "prs" | undefined;
  /** The project name shown as the view's title; undefined while the connection is not ready. */
  private project: string | undefined;
  /** The page posted `ready`: messages posted before that may be lost. */
  private pageReady = false;
  private readonly subscriptions: vscode.Disposable[] = [];
  private areasStore: BranchRunsStore | undefined;
  private areasOptions: BranchAreasOptions = {};
  private areasListener: { dispose(): void } | undefined;
  private areasConfig: vscode.Disposable | undefined;
  /** The last `branchAreas` message, JSON: the same one again is not posted. */
  private areasPosted = "";
  private areasMessage: ReturnType<typeof branchAreasMessage> | undefined;
  private link: AvatarLink | undefined;
  private readonly channel: PageChannel;
  private readonly visibility = new vscode.EventEmitter<boolean>();
  /** Fires when the view is shown or hidden (010 FR-011: facts are read only while shown). */
  readonly onDidChangeVisible = this.visibility.event;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly onMessage: (message: PageMessage) => void,
    /** The page's avatar channel (016): without it, initials only. */
    private readonly avatars?: AvatarLinks,
    /** The collector of "Developer: measure views" (037); absent: nothing is measured. */
    measures?: ViewMeasures,
  ) {
    // The model goes to the page through the page channel (037): numbered, kept while the view is hidden.
    this.channel = new PageChannel({
      post: (m) => {
        if (this.view) void this.view.webview.postMessage(m);
      },
      isVisible: () => !!this.view && this.pageReady && this.view.visible,
      patches: PATCH_VIEWS.includes("sidebar"),
      ...(measures ? { measure: { view: "sidebar", measures } } : {}),
    });
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    this.pageReady = false;
    this.applyTitle();
    this.link?.dispose();
    const link = this.avatars?.create(
      (m) => void view.webview.postMessage(m),
      () => view.visible,
    );
    this.link = link;
    const root = vscode.Uri.joinPath(this.extensionUri, "dist", "webview");
    view.webview.options = { enableScripts: true, localResourceRoots: [root] };
    view.webview.html = shell(view.webview, root);
    this.subscriptions.push(
      view.webview.onDidReceiveMessage((m: unknown) => {
        // The photos first: `avatarsWanted` never reaches the handling below.
        if (link?.intercept(m)) return;
        // `resync` and `renders` belong to the page channel.
        if (
          typeof m === "object" &&
          m !== null &&
          this.channel.intercept(m as Record<string, unknown>)
        )
          return;
        if (!isPageMessage(m)) return;
        if (m.type === "ready") {
          this.pageReady = true;
          this.channel.shown();
          this.flush();
        } else if (m.type === "openDetails") {
          // 012 FR-001: the details panel (the command opens or reveals it).
          void vscode.commands.executeCommand("romeo-azdo.details.open", m.id);
        } else if (
          handleBranchMessage(m, {
            openUrl: (url) => void vscode.env.openExternal(vscode.Uri.parse(url)),
            run: (command) => void vscode.commands.executeCommand(command),
          })
        ) {
          // 024: a run of an area, Show What Broke, Hide branch status.
        } else this.onMessage(m);
      }),
      view.onDidChangeVisibility(() => {
        this.syncAreasInterest();
        if (view.visible) {
          this.channel.shown();
          this.flush();
          link?.shown();
        }
        this.visibility.fire(view.visible);
      }),
      view.onDidDispose(() => {
        link?.dispose();
        if (this.link === link) this.link = undefined;
        this.view = undefined;
        this.pageReady = false;
        this.visibility.fire(false);
      }),
    );
    this.visibility.fire(view.visible);
  }

  /**
   * Connects the areas to the branch runs store (024 T009): the areas follow its snapshots and the
   * settings. The store reads for the areas while this view is visible and `ci.showBranchStatus` is
   * on. Call once; a second call replaces the first.
   */
  setBranchRunsStore(store: BranchRunsStore | undefined, options: BranchAreasOptions = {}): void {
    this.areasListener?.dispose();
    this.areasConfig?.dispose();
    this.areasStore?.setInterest("areas", false);
    this.areasStore = store;
    this.areasOptions = options;
    this.areasPosted = "";
    this.areasMessage = undefined;
    if (!store) return;
    this.areasListener = store.onDidChange(() => this.refreshAreas());
    this.areasConfig = vscode.workspace.onDidChangeConfiguration((e) => {
      if (affectsCi(e) || e.affectsConfiguration("romeo-azdo.coverage")) this.refreshAreas();
    });
    this.refreshAreas();
  }

  private showAreas(): (repositoryId: string) => boolean {
    return this.areasOptions.show ?? (() => branchWatchSettings().showBranchStatus);
  }

  private syncAreasInterest(): void {
    this.areasStore?.setInterest("areas", this.visible && branchWatchSettings().showBranchStatus);
  }

  /** Builds the message from the store and posts it when it changed. */
  refreshAreas(): void {
    const store = this.areasStore;
    if (!store) return;
    this.syncAreasInterest();
    const o = this.areasOptions;
    const userId = o.userId?.();
    const context: BranchAreasContext = {
      show: this.showAreas(),
      thresholds: coverageThresholds(),
      isMine: o.isMine ?? (() => false),
      now: new Date(),
      ...(userId ? { userId } : {}),
      ...(o.details ? { details: o.details } : {}),
      ...(o.coverage ? { coverage: o.coverage } : {}),
    };
    this.areasMessage = branchAreasMessage(
      store.snapshots,
      context,
      ciSettings().baseBranchAlarmSound,
    );
    this.postAreas();
  }

  private postAreas(force = false): void {
    if (!this.view || !this.pageReady || !this.areasMessage) return;
    const text = JSON.stringify(this.areasMessage);
    if (!force && text === this.areasPosted) return;
    this.areasPosted = text;
    void this.view.webview.postMessage(this.areasMessage);
  }

  /** The view's title: the project name when the connection is ready, else the view's name. */
  setProject(project: string | undefined): void {
    this.project = project;
    this.applyTitle();
  }

  private applyTitle(): void {
    if (this.view) this.view.title = this.project ?? "My sprint work";
  }

  /** Posts the view model now, or when the page is ready. `buildMs`: how long it took to build (measures). */
  update(model: SidebarViewModel, buildMs?: number): void {
    this.model = model;
    this.channel.send(model, buildMs);
    this.flush();
  }

  /** The flags of the targets the sidebar draws (017): posted now, or when the page is ready. */
  setMenuFlags(flags: MenuFlagsMap): void {
    // The same flags again post nothing: the page would draw for no reason.
    if (this.menuFlags && JSON.stringify(this.menuFlags) === JSON.stringify(flags)) return;
    this.menuFlags = flags;
    this.postMenuFlags();
  }

  private postMenuFlags(): void {
    if (this.view && this.pageReady && this.menuFlags)
      void this.view.webview.postMessage({ type: "menuFlags", flags: this.menuFlags });
  }

  /**
   * The read of a Retry ended (019 FR-009): the page stops showing "Retrying…". Posted after the
   * state of that read (the sidebar store fires synchronously), so the line has changed first. A hidden
   * view is not retained (no `retainContextWhenHidden`): its page starts again when shown, with no
   * busy state, so a message it cannot receive is not needed.
   */
  retryEnded(source: MissingSource): void {
    if (this.view && this.pageReady && this.view.visible)
      void this.view.webview.postMessage({ type: "retryEnded", source });
  }

  /** The busy, done, refused or failed of a Restart merge or Retarget (020 US2): the card shows it. */
  prWrite(event: Omit<Extract<HostMessage, { type: "prWrite" }>, "type">): void {
    if (this.view && this.pageReady && this.view.visible)
      void this.view.webview.postMessage({ type: "prWrite", ...event });
  }

  /** Shows the view and asks the page to reveal a work item (010 research R8). */
  async reveal(id: number): Promise<void> {
    this.pendingReveal = id;
    if (this.view) this.view.show(true);
    else await vscode.commands.executeCommand(`${MY_WORK_VIEW}.focus`);
    this.flush();
  }

  /** 025: shows the view and asks the page to switch to a tab (the status bar item opens Work). */
  async showTab(tab: "now" | "work" | "prs"): Promise<void> {
    this.pendingTab = tab;
    if (this.view) this.view.show(true);
    else await vscode.commands.executeCommand(`${MY_WORK_VIEW}.focus`);
    this.flush();
  }

  get visible(): boolean {
    return this.view?.visible ?? false;
  }

  private flush(): void {
    if (!this.view || !this.model) return;
    this.postMenuFlags();
    this.postAreas(true);
    if (this.pendingReveal !== undefined && this.pageReady && this.view.visible) {
      void this.view.webview.postMessage({
        type: "reveal",
        id: this.pendingReveal,
      });
      this.pendingReveal = undefined;
    }
    if (this.pendingTab !== undefined && this.pageReady && this.view.visible) {
      void this.view.webview.postMessage({ type: "showTab", tab: this.pendingTab });
      this.pendingTab = undefined;
    }
  }

  dispose(): void {
    this.areasListener?.dispose();
    this.areasConfig?.dispose();
    this.link?.dispose();
    this.channel.dispose();
    this.visibility.dispose();
    for (const s of this.subscriptions) s.dispose();
  }
}

function shell(webview: vscode.Webview, root: vscode.Uri): string {
  return shellHtml(webview.cspSource, (file) =>
    webview.asWebviewUri(vscode.Uri.joinPath(root, file)).toString(),
  );
}
