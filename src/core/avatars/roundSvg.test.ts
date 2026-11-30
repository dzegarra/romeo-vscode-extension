import { describe, expect, it } from "vitest";
import { avatarFileName, isPhotoDataUri, roundAvatarSvg } from "./roundSvg";

const PHOTO = "data:image/png;base64,iVBORw0KGgo=";

describe("roundAvatarSvg", () => {
  it("clips the photo with a circle", () => {
    const svg = roundAvatarSvg(PHOTO, 32)!;
    expect(svg).toContain('<clipPath id="c"><circle cx="16" cy="16" r="16"/></clipPath>');
    expect(svg).toContain(`href="${PHOTO}"`);
    expect(svg).toContain('clip-path="url(#c)"');
    expect(svg.startsWith("<svg ")).toBe(true);
  });

  it("refuses anything that is not a photo data URI", () => {
    expect(roundAvatarSvg("https://x/y.png")).toBeUndefined();
    expect(roundAvatarSvg('data:image/png;base64,AA"/><script>')).toBeUndefined();
    expect(roundAvatarSvg("data:image/svg+xml;base64,AAAA")).toBeUndefined();
    expect(isPhotoDataUri(PHOTO)).toBe(true);
  });
});

describe("avatarFileName", () => {
  it("is safe, stable and different for different keys", () => {
    const a = avatarFileName("aad.AbC-1_2");
    expect(a).toMatch(/^[A-Za-z0-9_-]+-[0-9a-f]+\.svg$/);
    expect(avatarFileName("aad.AbC-1_2")).toBe(a);
    expect(avatarFileName("aad.a/b")).not.toBe(avatarFileName("aad.a_b"));
    expect(avatarFileName("../../x")).not.toContain("/");
  });
});
