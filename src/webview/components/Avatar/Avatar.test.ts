import { describe, expect, it } from "vitest";
import { avatarColour, initials } from "./Avatar.tsx";

describe("avatarColour", () => {
  it("gives names with close letter sums different colours, and the accent to You", () => {
    expect(avatarColour("Iris Mendel")).not.toBe(avatarColour("Mendel Iris"));
    expect(avatarColour("You")).toBe("var(--accent)");
  });
});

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
