import { Emitter } from "../core/emitter";
import {
  resolveConnection,
  settingsAreComplete,
  type ConnectionSettings,
  type GitRemote,
} from "../core/connection/resolve";
import type { Auth } from "../azdo/auth";
import { isAzdoError } from "../azdo/errors";
import { connectionData, project as readProject } from "../azdo/endpoints/core";
import { withFeature } from "../azdo/feature";
import type { Gateway } from "../azdo/gateway";
import { isPersonKey, type PersonKey } from "../core/avatars/descriptor";

// Which organization and project the window works with, and who is signed in (001).
// Every view reads its state from here; it never throws to a view (constitution II).

export interface Me {
  id: string;
  displayName: string;
  uniqueName: string;
  /** The key of the user's photo; absent when the answer has none. */
  subjectDescriptor?: PersonKey;
}

export interface Connection {
  org: string;
  project: string;
  projectId: string;
  /** The process of the project (`capabilities.processTemplate.templateTypeId`), for 002. */
  templateTypeId: string;
  /** The process name (`capabilities.processTemplate.templateName`, API-ORG-2), for the Glossary header. */
  templateName?: string;
  /** The project's default team (API-ORG-2): its backlog configuration names the levels in the Glossary. */
  defaultTeam?: { id: string; name: string };
  source: "settings" | "remote";
  auth: "microsoft" | "pat";
}

export type ConnectionState =
  | { kind: "loading" }
  | { kind: "noProject" }
  | { kind: "signIn"; org: string }
  | { kind: "patRefused"; org: string }
  | { kind: "identityNotAccepted"; org: string }
  | { kind: "projectNotFound"; org: string; project: string }
  | { kind: "offline"; org: string }
  | { kind: "error"; org: string; message: string }
  | { kind: "ready"; connection: Connection; me: Me };

export interface ConnectionDeps {
  settings: () => ConnectionSettings;
  remotes: () => Promise<GitRemote[]>;
  gateway: Gateway;
  auth: Pick<Auth, "usesPat">;
}

export class ConnectionStore {
  private current: ConnectionState = { kind: "loading" };
  private readonly changed = new Emitter<ConnectionState>();
  readonly onDidChange = this.changed.event;
  private run = 0;
  /** `connectionData` is read once per session and organization (FR-012). */
  private readonly meByOrg = new Map<string, Me>();

  constructor(private readonly deps: ConnectionDeps) {}

  get state(): ConnectionState {
    return this.current;
  }

  /** The ready connection, or undefined. */
  get ready(): Extract<ConnectionState, { kind: "ready" }> | undefined {
    return this.current.kind === "ready" ? this.current : undefined;
  }

  private set(state: ConnectionState): void {
    this.current = state;
    this.changed.fire(state);
  }

  /** Resolves again (start, remote or setting change, sign-in, Retry). Later calls win. */
  async refresh(options: { forgetIdentity?: boolean } = {}): Promise<ConnectionState> {
    const run = ++this.run;
    if (options.forgetIdentity) this.meByOrg.clear();
    if (this.current.kind !== "ready") this.set({ kind: "loading" });
    const settings = this.deps.settings();
    const remotes = settingsAreComplete(settings) ? [] : await this.deps.remotes();
    if (run !== this.run) return this.current;
    const resolved = resolveConnection(settings, remotes);
    if (resolved.kind === "none") {
      this.set({ kind: "noProject" });
      return this.current;
    }
    const { org, project, source } = resolved;
    // A project switch shows its loading state at once, not the old project's data.
    const ready = this.ready;
    if (
      ready &&
      (ready.connection.org.toLowerCase() !== org.toLowerCase() ||
        ready.connection.project.toLowerCase() !== project.toLowerCase())
    )
      this.set({ kind: "loading" });
    const next = await withFeature("connection", () => this.connect(org, project, source));
    if (run === this.run) this.set(next);
    return this.current;
  }

  private async connect(
    org: string,
    project: string,
    source: "settings" | "remote",
  ): Promise<ConnectionState> {
    const usesPat = await this.deps.auth.usesPat(org);
    try {
      const key = org.toLowerCase();
      let me = this.meByOrg.get(key);
      if (!me) {
        const data = await connectionData(this.deps.gateway, org);
        const u = data.authenticatedUser;
        me = {
          id: u.id,
          displayName: u.customDisplayName ?? u.providerDisplayName ?? "",
          uniqueName: u.properties?.Account?.$value ?? "",
          ...(isPersonKey(u.subjectDescriptor) ? { subjectDescriptor: u.subjectDescriptor } : {}),
        };
        this.meByOrg.set(key, me);
      }
      const p = await readProject(this.deps.gateway, org, project);
      return {
        kind: "ready",
        connection: {
          org,
          project: p.name,
          projectId: p.id,
          templateTypeId: p.capabilities?.processTemplate?.templateTypeId ?? "",
          ...(p.capabilities?.processTemplate?.templateName
            ? { templateName: p.capabilities.processTemplate.templateName }
            : {}),
          ...(p.defaultTeam ? { defaultTeam: p.defaultTeam } : {}),
          source,
          auth: usesPat ? "pat" : "microsoft",
        },
        me,
      };
    } catch (e) {
      if (!isAzdoError(e)) throw e;
      switch (e.kind) {
        case "signInRequired":
          return usesPat ? { kind: "patRefused", org } : { kind: "signIn", org };
        case "identityNotAccepted":
          return { kind: "identityNotAccepted", org };
        case "projectNotFound":
          return { kind: "projectNotFound", org, project };
        case "offline":
          return { kind: "offline", org };
        case "throttled":
        case "http":
          if (e.status === 404) return { kind: "projectNotFound", org, project };
          return { kind: "error", org, message: e.message };
      }
    }
  }
}
