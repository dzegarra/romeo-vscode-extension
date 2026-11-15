// A minimal event emitter for modules that must not import vscode (they are unit-tested
// in Node). Adapters turn it into a vscode.Event where VS Code needs one.

export type Listener<T> = (value: T) => void;

export class Emitter<T> {
  private readonly listeners = new Set<Listener<T>>();

  readonly event = (listener: Listener<T>): { dispose(): void } => {
    this.listeners.add(listener);
    return { dispose: () => this.listeners.delete(listener) };
  };

  fire(value: T): void {
    for (const l of this.listeners) l(value);
  }

  dispose(): void {
    this.listeners.clear();
  }
}
