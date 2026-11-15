import type { PageMessage } from "../protocol.ts";

// The webview's handle to VS Code: post typed messages, keep UI-only state across reloads.

interface VsCodeApi {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
}
declare function acquireVsCodeApi(): VsCodeApi;

const api: VsCodeApi =
  typeof acquireVsCodeApi === "function"
    ? acquireVsCodeApi()
    : { postMessage: () => undefined, getState: () => undefined, setState: () => undefined };

export const post = (message: PageMessage): void => api.postMessage(message);

export interface UiState {
  /** Fold state by key: `group:<key>`, `section:<group>:<category>`, `closed:<group>`, `card:<id>`. */
  folds: Record<string, boolean>;
  selected?: number;
}

export function loadUiState(): UiState {
  const s = api.getState() as Partial<UiState> | undefined;
  return {
    folds: s?.folds ?? {},
    ...(typeof s?.selected === "number" ? { selected: s.selected } : {}),
  };
}

/** VS Code's setState returns the state: never hand that back (an effect would treat it as cleanup). */
export function saveUiState(s: UiState): void {
  api.setState(s);
}
