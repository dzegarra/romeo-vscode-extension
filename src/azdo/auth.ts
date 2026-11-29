import type * as vscode from "vscode";
import { Emitter } from "../core/emitter";
import type { AuthProvider } from "./gateway";

// Sign-in (001/FR-007..FR-011): the VS Code Microsoft session for the Azure DevOps
// resource, or a personal access token from secret storage. Tokens live in memory only and
// never leave this module except as the Authorization header (FR-014).
//
// - Background requests are always silent; only signIn() may open a dialog (FR-008), and
//   several clicks share one dialog.
// - Only the account the user chose is asked for (FR-009): asked without one, VS Code can
//   answer with another signed-in account, for instance when the chosen one silently dropped
//   out (its refresh token died, API-ORG-8). No account chosen yet: signed out, VS Code is not asked.
// - Parallel requests share one silent lookup; a signed-out window asks VS Code at most once a
//   minute, whatever the number of requests (sessionsChanged() lifts that wait).

export const AZURE_DEVOPS_SCOPE = "499b84ac-1321-427f-aa17-267ca6975798/.default";
const PROVIDER = "microsoft";
const ACCOUNT_KEY = "romeo-azdo.account";
const EXPIRY_MARGIN_MS = 5 * 60 * 1000;
/** When a token's expiry cannot be read, reuse it this long. */
const UNKNOWN_EXPIRY_MS = 10 * 60 * 1000;
/** A signed-out window asks VS Code again this often at most. */
export const SIGNED_OUT_RETRY_MS = 60 * 1000;

export const patSecretKey = (org: string): string => `romeo-azdo.pat:${org.toLowerCase()}`;

export interface AuthDeps {
  getSession(
    providerId: string,
    scopes: readonly string[],
    options: vscode.AuthenticationGetSessionOptions,
  ): Thenable<vscode.AuthenticationSession | undefined>;
  /** Shared by the windows (globalState). */
  state: Pick<vscode.Memento, "get" | "update">;
  secrets: Pick<vscode.SecretStorage, "get" | "store" | "delete">;
  now?: () => number;
}

export interface RememberedAccount {
  id: string;
  label: string;
}

/** Reads `exp` of a JWT access token, in epoch milliseconds. */
export function tokenExpiry(accessToken: string): number | undefined {
  const payload = accessToken.split(".")[1];
  if (!payload) return undefined;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      exp?: unknown;
    };
    return typeof claims.exp === "number" ? claims.exp * 1000 : undefined;
  } catch {
    return undefined;
  }
}

export class Auth implements AuthProvider {
  private cached: { token: string; expiresAt: number } | undefined;
  private pending: Promise<string | undefined> | undefined;
  private signingIn: Promise<RememberedAccount | undefined> | undefined;
  private retryAt = 0;
  private readonly pats = new Map<string, string | undefined>();
  private readonly changed = new Emitter<void>();
  /** Fires after sign-in, sign-out, or a token stored or removed. */
  readonly onDidChange = this.changed.event;

  constructor(private readonly deps: AuthDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  account(): RememberedAccount | undefined {
    return this.deps.state.get<RememberedAccount>(ACCOUNT_KEY);
  }

  async usesPat(org: string): Promise<boolean> {
    return (await this.pat(org)) !== undefined;
  }

  async authorization(org: string, { refresh }: { refresh: boolean }): Promise<string | undefined> {
    const pat = await this.pat(org);
    if (pat !== undefined) return "Basic " + Buffer.from(":" + pat).toString("base64");
    if (refresh) this.cached = undefined;
    if (this.cached && this.cached.expiresAt - EXPIRY_MARGIN_MS > this.now())
      return `Bearer ${this.cached.token}`;
    const token = await (this.pending ??= this.silentToken().finally(() => {
      this.pending = undefined;
    }));
    return token === undefined ? undefined : `Bearer ${token}`;
  }

  /** The only path that may show a dialog: Sign in, or Choose project while signed out (FR-008). */
  signIn(): Promise<RememberedAccount | undefined> {
    return (this.signingIn ??= this.runSignIn().finally(() => {
      this.signingIn = undefined;
    }));
  }

  /** The Microsoft sessions changed (a sign-in in another window): the next request asks at once. */
  sessionsChanged(): void {
    this.retryAt = 0;
  }

  private async runSignIn(): Promise<RememberedAccount | undefined> {
    const session = await this.deps.getSession(PROVIDER, [AZURE_DEVOPS_SCOPE], {
      createIfNone: true,
      clearSessionPreference: true,
    });
    if (!session) return undefined;
    await this.remember(session);
    this.retryAt = 0;
    this.changed.fire();
    return this.account();
  }

  /**
   * Forgets the account and the token in memory, and deletes the stored personal access token of
   * the organizations given. VS Code keeps its own Microsoft session (the Accounts menu removes it).
   */
  async signOut(orgs: readonly string[] = []): Promise<void> {
    this.cached = undefined;
    await this.deps.state.update(ACCOUNT_KEY, undefined);
    for (const org of orgs) {
      await this.deps.secrets.delete(patSecretKey(org));
      this.pats.set(org.toLowerCase(), undefined);
    }
    this.changed.fire();
  }

  async storePat(org: string, pat: string): Promise<void> {
    await this.deps.secrets.store(patSecretKey(org), pat);
    this.pats.set(org.toLowerCase(), pat);
    this.changed.fire();
  }

  async removePat(org: string): Promise<void> {
    await this.deps.secrets.delete(patSecretKey(org));
    this.pats.set(org.toLowerCase(), undefined);
    this.changed.fire();
  }

  /** Secret storage changed in another window. */
  forgetPatCache(): void {
    this.pats.clear();
  }

  private async pat(org: string): Promise<string | undefined> {
    const key = org.toLowerCase();
    if (!this.pats.has(key))
      this.pats.set(key, (await this.deps.secrets.get(patSecretKey(org))) || undefined);
    return this.pats.get(key);
  }

  private async silentToken(): Promise<string | undefined> {
    const remembered = this.account();
    if (!remembered || this.now() < this.retryAt) return this.signedOut();
    const session = await this.deps.getSession(PROVIDER, [AZURE_DEVOPS_SCOPE], {
      silent: true,
      account: remembered,
    });
    if (!session) return this.signedOut();
    this.retryAt = 0;
    this.cached = {
      token: session.accessToken,
      expiresAt: tokenExpiry(session.accessToken) ?? this.now() + UNKNOWN_EXPIRY_MS,
    };
    return session.accessToken;
  }

  private signedOut(): undefined {
    this.cached = undefined;
    if (this.now() >= this.retryAt) this.retryAt = this.now() + SIGNED_OUT_RETRY_MS;
    return undefined;
  }

  private async remember(session: vscode.AuthenticationSession): Promise<void> {
    this.cached = undefined;
    await this.deps.state.update(ACCOUNT_KEY, {
      id: session.account.id,
      label: session.account.label,
    });
  }
}
