import type * as vscode from "vscode";

// The activity bar badge (024 FR-013): the counts of every source added up (this one adds +1 per
// broken watched branch; 028 adds its own), with a tooltip that names them. The carrier is the
// Worktrees view's `TreeView.badge`. UNVERIFIED on VS Code 1.95: whether the badge of a collapsed
// view reaches the activity bar. The carrier is swappable: pass another `BadgeCarrier`
// (for example a one-line native "Branch status" view) without touching the sums.

export interface BadgeCarrier {
  set(badge: vscode.ViewBadge | undefined): void;
}

export class ActivityBadge {
  private readonly sources = new Map<string, { count: number; lines: readonly string[] }>();

  constructor(private carrier: BadgeCarrier) {}

  /** Swaps the carrier and draws the current sum on it. */
  useCarrier(carrier: BadgeCarrier): void {
    this.carrier.set(undefined);
    this.carrier = carrier;
    this.draw();
  }

  /** A source's count and the lines that name what is counted; 0 removes it. */
  set(source: string, count: number, lines: readonly string[] = []): void {
    if (count > 0) this.sources.set(source, { count, lines });
    else this.sources.delete(source);
    this.draw();
  }

  get total(): number {
    let sum = 0;
    for (const s of this.sources.values()) sum += s.count;
    return sum;
  }

  private draw(): void {
    const value = this.total;
    if (value === 0) {
      this.carrier.set(undefined);
      return;
    }
    const tooltip = [...this.sources.values()].flatMap((s) => s.lines).join("\n");
    this.carrier.set({ value, tooltip });
  }

  dispose(): void {
    this.carrier.set(undefined);
  }
}
