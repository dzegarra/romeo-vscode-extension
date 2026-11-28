import { useCallback, useEffect, useState } from "react";
import type { PageMessage } from "./protocol.ts";

// The page's handle to VS Code, as React hooks: the API acquired once (VS Code allows one call
// per page), UI state that survives the view being hidden, and the host's messages.

interface VsCodeApi {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState<T>(state: T): T;
}
declare function acquireVsCodeApi(): VsCodeApi;

/** The VS Code API of the page, acquired once. Outside a webview (tests, previews) a no-op stand-in. */
export function vsCodeApi(): VsCodeApi {
  const holder = globalThis as { __vscodeApi?: VsCodeApi };
  holder.__vscodeApi ??=
    typeof acquireVsCodeApi === "function"
      ? acquireVsCodeApi()
      : {
          postMessage: () => undefined,
          getState: () => undefined,
          setState: <T>(s: T) => s,
        };
  return holder.__vscodeApi;
}

/** Posts a message to the host. Returns nothing: an effect must never hand back a value. */
export function post(message: PageMessage): void {
  vsCodeApi().postMessage(message);
}

/**
 * React state saved in the webview state, over the defaults. VS Code's setState returns the state:
 * the effect below must not hand it back, React would take it for a cleanup function.
 */
export function useVsCodeState<State extends object>(
  defaults: State,
): [State, (change: Partial<State> | ((current: State) => Partial<State>)) => void] {
  const [state, setState] = useState<State>(() => ({
    ...defaults,
    ...(vsCodeApi().getState() as Partial<State> | undefined),
  }));
  useEffect(() => {
    vsCodeApi().setState(state);
  }, [state]);
  const update = useCallback((change: Partial<State> | ((current: State) => Partial<State>)) => {
    setState((current) => ({
      ...current,
      ...(typeof change === "function" ? change(current) : change),
    }));
  }, []);
  return [state, update];
}

/** Calls `handler` for every message the host posts (the caller checks its shape). */
export function useHostMessages(handler: (data: unknown) => void): void {
  useEffect(() => {
    const listener = ({ data }: MessageEvent) => handler(data);
    window.addEventListener("message", listener);
    return () => window.removeEventListener("message", listener);
  }, [handler]);
}
