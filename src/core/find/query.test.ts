import { describe, expect, it } from "vitest";
import { isSearch, MIN_QUERY, searchExamples, searchFor, type Findable } from "./query";

const entry: Findable = { ids: [1234], texts: ["[Web] Rôle éditor", "Ana Núñez"] };
const finds = (query: string, one = entry): boolean =>
  searchFor(query, [one])?.matches(one) ?? false;
const titled = (title: string): Findable => ({ texts: [title] });

describe("searchFor (042/FR-001)", () => {
  it("does not search under the minimum, the # not counted", () => {
    expect(MIN_QUERY).toBe(2);
    for (const query of ["", " ", "a", " 1 ", "#1", "# 1"]) {
      expect(searchFor(query, [entry])).toBeUndefined();
      expect(isSearch(query)).toBe(false);
    }
    expect(isSearch("#12")).toBe(true);
  });

  it("takes any part of the id, with or without #", () => {
    expect(finds("23")).toBe(true);
    expect(finds("#23")).toBe(true);
    expect(finds("99")).toBe(false);
  });

  it("ignores capitals and accents in the title and the person", () => {
    expect(finds("ROLE EDI")).toBe(true);
    expect(finds("núnez")).toBe(true);
    expect(finds("nunez")).toBe(true);
    expect(finds("[web]")).toBe(true);
  });

  it("wants every word, in any order and any part of a word", () => {
    const milk = titled("monitor milk machine");
    for (const query of ["mon milk", "milk mon", "chine  tor"])
      expect(finds(query, milk)).toBe(true);
    expect(finds("mon tea", milk)).toBe(false);
  });

  it("takes the words from different texts and the id", () => {
    expect(finds("ana role")).toBe(true);
    expect(finds("#12 editor")).toBe(true);
  });

  it("works without an id", () => {
    expect(finds("ana", titled("Banana"))).toBe(true);
    expect(finds("12", titled("none"))).toBe(false);
  });
});

describe("similar words (042/FR-001)", () => {
  const near = (query: string, title: string): boolean => {
    const search = searchFor(query, [titled(title)])!;
    expect(search.similar).toBe(search.matches(titled(title)));
    return search.similar;
  };

  it("takes one letter missing, added, wrong or swapped", () => {
    for (const query of ["mnitor", "moniitor", "monitar", "mointor", "mnitor milk"])
      expect(near(query, "Monitor milk machine")).toBe(true);
  });

  it("takes two from 8 letters, and a word not finished", () => {
    expect(near("mnitr", "Monitor")).toBe(false);
    expect(near("dashbaord", "Dashboard")).toBe(true);
    expect(near("dshbaord", "Dashboard")).toBe(true);
    expect(near("dashbao", "Dashboard")).toBe(true);
  });

  it("keeps short words and ids exact", () => {
    expect(near("mlik", "Milk")).toBe(false);
    const other = { ids: [12345], texts: ["Version 12345"] };
    expect(searchFor("12346", [other])?.similar).toBe(false);
    expect(finds("12346", other)).toBe(false);
  });

  it("is left out when something has the words as typed", () => {
    const [store, story] = [titled("Store"), titled("Story")];
    const both = searchFor("store", [story, store])!;
    expect([both.similar, both.matches(store), both.matches(story)]).toEqual([false, true, false]);
    const alone = searchFor("store", [story])!;
    expect([alone.similar, alone.matches(story)]).toEqual([true, true]);
  });
});

describe("searchExamples", () => {
  it("has an id, another item's title and a person", () => {
    const items = [
      { id: 41, title: "Export orders" },
      { id: 42, title: "Login", person: "Ana Núñez" },
    ];
    expect(searchExamples(items)).toEqual(["#41", "Login", "Ana Núñez"]);
  });

  it("leaves out what the board lacks and what is too short to search", () => {
    expect(searchExamples([{ id: 41, title: "Login" }])).toEqual(["#41", "Login"]);
    expect(searchExamples([{ id: 1, title: "Login" }])).toEqual(["Login"]);
    expect(searchExamples([])).toEqual([]);
  });
});
