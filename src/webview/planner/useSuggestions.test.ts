import { describe, expect, it } from "vitest";
import { SUGGESTIONS, suggestionAnswer } from "./fixtures.ts";
import {
  initialSuggestions,
  suggestionReducer,
  type SuggestionAction,
  type SuggestionState,
} from "./useSuggestions.ts";

const { type: _type, ...LIST } = SUGGESTIONS;
const KEY = "dependency:104>303";
const run = (...actions: SuggestionAction[]): SuggestionState =>
  actions.reduce(suggestionReducer, initialSuggestions(true));
const list: SuggestionAction = { type: "list", list: LIST };
const ask = (seq: number, option = 0): SuggestionAction => ({
  type: "ask",
  picked: { key: KEY, option, seq },
});
const answer = (seq: number): SuggestionAction => ({
  type: "answer",
  answer: suggestionAnswer(seq),
});
const gone: SuggestionAction = { type: "list", list: { ...LIST, items: LIST.items.slice(1) } };
const applied: SuggestionAction = { type: "applied", key: KEY, at: 5 };

describe("the page's Suggestions (043)", () => {
  it("takes only the answer of the key, option and pick asked last", () => {
    expect(run(list, ask(2), answer(1)).answer).toBeUndefined();
    expect(run(list, ask(1, 1), answer(1)).answer).toBeUndefined();
    expect(run(list, ask(1), answer(1)).answer?.signature).toBe("writes-303");
  });

  it("drops a picked card that left the list", () => {
    expect(run(list, ask(1), gone).selected).toBeUndefined();
  });

  it("keeps the applied card when its own write took it from the list first", () => {
    const state = run(list, ask(1), answer(1), { type: "applying" }, gone, applied);
    expect(state.applied.map((a) => a.suggestion.key)).toEqual([KEY]);
    expect(state.selected).toBeUndefined();
    expect(suggestionReducer(state, { type: "load" }).applied).toEqual([]);
  });

  it("ends the apply when its answer says nothing was written", () => {
    const changed: SuggestionAction = {
      type: "answer",
      answer: { ...suggestionAnswer(1), changed: true },
    };
    const state = run(list, ask(1), answer(1), { type: "applying" }, changed);
    expect(state.applying).toBeUndefined();
    expect(state.answer?.changed).toBe(true);
  });

  it("closing forgets everything but the list", () => {
    const state = run(list, ask(1), answer(1), { type: "applying" }, applied, {
      type: "open",
      open: false,
    });
    expect(state).toEqual({ open: false, applied: [], list: LIST });
  });
});
