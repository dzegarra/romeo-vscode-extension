// The classes of failure the views tell apart (001/FR-013). Messages never contain a
// token (001/FR-014): they are built from the status and the server's short message.

export type AzdoErrorKind =
  | "signInRequired"
  | "identityNotAccepted"
  | "projectNotFound"
  | "offline"
  | "throttled"
  | "http";

export class AzdoError extends Error {
  override readonly name = "AzdoError";

  constructor(
    readonly kind: AzdoErrorKind,
    message: string,
    readonly status?: number,
    /** The server's error key (`typeKey`), e.g. `AadUserStateException`, when it gave one. */
    readonly typeKey?: string,
  ) {
    super(message);
  }
}

export function isAzdoError(e: unknown, kind?: AzdoErrorKind): e is AzdoError {
  return e instanceof AzdoError && (kind === undefined || e.kind === kind);
}
