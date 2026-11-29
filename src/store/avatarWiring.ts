import type { PersonKey } from "../core/avatars/descriptor";

// Which events reach `AvatarStore` (016 T016): a change of connection (organization or account)
// empties its memory; sign-out and a change of sign-in clear the folder. A start-up with a
// connection already known is only a connection change: it never clears the folder (SC-002).

export interface Disposable {
  dispose(): void;
}

export interface AvatarWiringDeps {
  store: { connectionChanged(): void; reset(options?: { refuse?: boolean }): Promise<void> };
  onConnectionChange: (listener: () => void) => Disposable;
  /** `Auth.onDidChange`: sign-in, sign-out, a token stored or removed. Always a change. */
  onAuthChange: (listener: () => void) => Disposable;
  /** The Microsoft sessions changed: also fires on a token renewal, so it is only a hint. */
  onSessionsChange: (listener: () => void) => Disposable;
  /** The account id the extension uses now (`Auth.account()`). */
  usedAccount: () => string | undefined;
  /** The accounts of the provider now (`getAccounts`): no dialog, no prompt. May reject. */
  availableAccounts: () => PromiseLike<readonly { id: string }[]>;
  /** The user's own key now; a change after the pages are ready makes them post it. */
  me: () => PersonKey | undefined;
  meChanged: () => void;
  /** A rejection of `reset` (the folder could not be cleared): logged, never unhandled. */
  report: (error: unknown) => void;
}

/**
 * A sessions event ended the account the photos belong to: the account used before is gone from
 * the provider, or another one is in use now. An unknown answer (`accounts` undefined) or no
 * account in use is no change: the folder stays (SC-002, a renewal fires the same event).
 */
export function sessionsEndedAccount(input: {
  before: string | undefined;
  now: string | undefined;
  accounts: readonly { id: string }[] | undefined;
}): boolean {
  const { before, now, accounts } = input;
  if (before === undefined || accounts === undefined) return false;
  return now !== before || !accounts.some((a) => a.id === before);
}

export function wireAvatarStore(deps: AvatarWiringDeps): Disposable {
  let lastMe = deps.me();
  let lastAccount = deps.usedAccount();
  let connectionChanges = 0;
  const subscriptions = [
    deps.onConnectionChange(() => {
      connectionChanges++;
      deps.store.connectionChanged();
      const me = deps.me();
      if (me !== lastMe) {
        lastMe = me;
        deps.meChanged();
      }
    }),
    deps.onAuthChange(() => {
      lastAccount = deps.usedAccount();
      deps.store.reset().catch(deps.report);
    }),
    deps.onSessionsChange(() => {
      const before = lastAccount;
      const now = deps.usedAccount();
      lastAccount = now;
      const changes = connectionChanges;
      void (async () => {
        let accounts: readonly { id: string }[] | undefined;
        try {
          accounts = await deps.availableAccounts();
        } catch {
          return; // unknown: not a reason to clear the folder
        }
        // The refresh may have ended while the accounts were asked: then nothing is left to wait for.
        if (sessionsEndedAccount({ before, now, accounts }))
          await deps.store.reset({ refuse: connectionChanges === changes });
      })().catch(deps.report);
    }),
  ];
  return { dispose: () => subscriptions.forEach((s) => s.dispose()) };
}
