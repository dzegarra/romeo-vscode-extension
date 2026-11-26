import { describe, expect, it } from "vitest";
import { TOKEN, makeGateway } from "../../../test/support/fakeGateway";
import { MAX_IMAGE_BYTES, imageAsDataUri } from "./wit";

const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
const b64 = Buffer.from(png).toString("base64");
const own = "https://dev.azure.com/o/p/_apis/wit/attachments/abc?fileName=a.png";

describe("imageAsDataUri (research R6, constitution VII)", () => {
  it("returns a data URI and sends the token to the organization's host", async () => {
    const { gateway, calls } = makeGateway([
      { body: png, headers: { "content-type": "image/png" } },
    ]);
    expect(await imageAsDataUri(gateway, "o", own)).toBe(`data:image/png;base64,${b64}`);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url.host).toBe("dev.azure.com");
    expect(calls[0]!.url.pathname).toBe("/o/p/_apis/wit/attachments/abc");
    expect(calls[0]!.url.searchParams.get("fileName")).toBe("a.png");
    expect((calls[0]!.init.headers as Record<string, string>)["Authorization"]).toBe(TOKEN);
  });

  it("accepts the {org}.visualstudio.com host and drops content-type parameters", async () => {
    const { gateway, calls } = makeGateway([
      { body: png, headers: { "content-type": "image/jpeg; charset=binary" } },
    ]);
    const url = "https://o.visualstudio.com/p/_apis/wit/attachments/abc";
    expect(await imageAsDataUri(gateway, "o", url)).toBe(`data:image/jpeg;base64,${b64}`);
    expect(calls[0]!.url.host).toBe("o.visualstudio.com");
  });

  it.each([
    "https://evil.example.com/o/p/_apis/wit/attachments/abc",
    "https://dev.azure.com/other/p/_apis/wit/attachments/abc",
    "https://dev.azure.com/o/../other/x",
    "https://dev.azure.com.evil.com/o/x",
    "https://other.visualstudio.com/x",
    "https://o.visualstudio.com.evil.com/x",
    "http://dev.azure.com/o/x",
    "https://user:pw@dev.azure.com/o/x",
    "https://dev.azure.com:8443/o/x",
    "not a url",
    "data:image/png;base64,AAAA",
  ])("sends no request for %s", async (url) => {
    const { gateway, calls } = makeGateway([]);
    expect(await imageAsDataUri(gateway, "o", url)).toBeUndefined();
    expect(calls).toHaveLength(0);
  });

  it("refuses a non-image content type", async () => {
    const { gateway } = makeGateway([{ body: "<html>", headers: { "content-type": "text/html" } }]);
    expect(await imageAsDataUri(gateway, "o", own)).toBeUndefined();
  });

  it("refuses a body over 10 MB (declared or not)", async () => {
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1);
    const declared = makeGateway([
      {
        body: png,
        headers: { "content-type": "image/png", "content-length": String(big.byteLength) },
      },
    ]);
    expect(await imageAsDataUri(declared.gateway, "o", own)).toBeUndefined();
    const undeclared = makeGateway([{ body: big, headers: { "content-type": "image/png" } }]);
    expect(await imageAsDataUri(undeclared.gateway, "o", own)).toBeUndefined();
  });

  it("keeps a body of exactly 10 MB", async () => {
    const { gateway } = makeGateway([
      { body: new Uint8Array(MAX_IMAGE_BYTES), headers: { "content-type": "image/png" } },
    ]);
    expect(await imageAsDataUri(gateway, "o", own)).toMatch(/^data:image\/png;base64,/);
  });

  it("a failed request throws like the other endpoints", async () => {
    const { gateway } = makeGateway([{ status: 404 }]);
    await expect(imageAsDataUri(gateway, "o", own)).rejects.toMatchObject({ kind: "http" });
  });
});
