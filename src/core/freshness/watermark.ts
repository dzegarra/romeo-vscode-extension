// The "changed since" watermark per query shape (006 FR-007). It is the server's own `asOf`
// of the previous answer, never the local clock, so clock skew cannot lose a change.

export class Watermarks {
  private readonly byShape = new Map<string, string>();

  get(shape: string): string | undefined {
    return this.byShape.get(shape);
  }

  /** Keep the newest asOf: a slow, older answer must not move the watermark back. */
  record(shape: string, asOf: string): void {
    const current = this.byShape.get(shape);
    if (current === undefined || Date.parse(asOf) >= Date.parse(current)) {
      this.byShape.set(shape, asOf);
    }
  }

  /** A full refresh resets one shape, or all of them without an argument. */
  reset(shape?: string): void {
    if (shape === undefined) this.byShape.clear();
    else this.byShape.delete(shape);
  }
}
