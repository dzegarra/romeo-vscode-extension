import { vi } from "vitest";
import { Gateway, type AuthProvider, type GatewayOptions } from "../../src/azdo/gateway";

// A gateway with a fake clock, a fake sleep (advances the clock) and a scripted fetch.

export const TOKEN = "Bearer secret-token-value-123";

export interface Scripted {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
  /** Throw like fetch does when the network is down. */
  networkError?: boolean;
}

export function makeGateway(
  script: Scripted[] | ((url: URL, init: RequestInit) => Scripted),
  extra: Partial<GatewayOptions> = {},
) {
  let clock = 1_700_000_000_000;
  const now = () => clock;
  const sleeps: number[] = [];
  const sleep = (ms: number) => {
    sleeps.push(ms);
    clock += Math.max(0, ms);
    return Promise.resolve();
  };
  const calls: { url: URL; init: RequestInit }[] = [];
  const queue = Array.isArray(script) ? [...script] : undefined;
  const fetchFn = vi.fn((input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const i = init ?? {};
    calls.push({ url, init: i });
    const step = queue
      ? queue.shift()
      : (script as (url: URL, init: RequestInit) => Scripted)(url, i);
    if (!step) throw new Error(`No scripted answer for ${url.pathname}`);
    if (step.networkError) return Promise.reject(new TypeError("fetch failed"));
    const body =
      step.body === undefined
        ? ""
        : step.body instanceof Uint8Array || typeof step.body === "string"
          ? step.body
          : JSON.stringify(step.body);
    return Promise.resolve(
      // A 204 takes no body, not even an empty one.
      new Response(step.status === 204 ? null : (body as BodyInit), {
        status: step.status ?? 200,
        // An object body is JSON: say so, as the server does (a string is sent as given).
        headers:
          typeof step.body === "object" && step.body !== null && !(step.body instanceof Uint8Array)
            ? { "Content-Type": "application/json", ...step.headers }
            : step.headers,
      }),
    );
  });
  const auth: AuthProvider & { refreshes: number } = {
    refreshes: 0,
    authorization(_org, { refresh }) {
      if (refresh) auth.refreshes++;
      return Promise.resolve(TOKEN);
    },
  };
  const gateway = new Gateway({
    auth,
    fetch: fetchFn as unknown as typeof fetch,
    now,
    sleep,
    ...extra,
  });
  return { gateway, calls, sleeps, auth, now, advance: (ms: number) => (clock += ms) };
}

/** The JSON body a request sent (the gateway always sends a string). */
export function sentBody<T = Record<string, unknown>>(init: RequestInit): T {
  if (typeof init.body !== "string") throw new Error("No JSON body");
  return JSON.parse(init.body) as T;
}
