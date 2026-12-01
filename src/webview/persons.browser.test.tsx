import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import type { PersonWantedMessage } from "./personMessages";
import { createPersonStore, usePerson } from "./persons.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

describe("usePerson (018 FR-011)", () => {
  it("asks once per key, shows the answer and replaces it by a newer one", async () => {
    const sent: PersonWantedMessage[] = [];
    const store = createPersonStore((m) => sent.push(m));
    function View() {
      const card = usePerson("aad.u2", "User 2", store);
      return <span>{card ? (card.email ?? "no email") : "waiting"}</span>;
    }
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => root!.render(<View />));
    await act(async () => root!.render(<View />));
    expect(sent).toEqual([{ type: "personWanted", key: "aad.u2", name: "User 2" }]);
    expect(host.textContent).toBe("waiting");
    await act(async () => {
      store.receive({ type: "person", key: "aad.u2", card: { key: "aad.u2", name: "User 2" } });
    });
    expect(host.textContent).toBe("no email");
    await act(async () => {
      store.receive({
        type: "person",
        key: "aad.u2",
        card: { key: "aad.u2", name: "User 2", email: "user2@example.org" },
      });
    });
    expect(host.textContent).toBe("user2@example.org");
    expect(store.receive({ type: "avatars" })).toBe(false);
  });
});
