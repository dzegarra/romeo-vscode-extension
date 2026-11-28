import { describe, expect, it } from "vitest";
import { initials } from "./Avatar.tsx";

describe("initials", () => {
  it("takes letters and digits only, never punctuation", () => {
    expect(initials("Iris Mendel")).toBe("IM");
    expect(initials("<b>Eve</b>")).toBe("B");
    expect(initials("<Ana <Bo")).toBe("AB");
    expect(initials("User 2")).toBe("U2");
    expect(initials("You")).toBe("Y");
  });
  it("says nothing when there is no letter or digit", () => {
    expect(initials("<<>>")).toBe("");
    expect(initials("--")).toBe("");
  });
});
