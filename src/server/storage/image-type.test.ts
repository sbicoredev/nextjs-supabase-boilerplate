import { describe, expect, it } from "vitest";

import { detectImageType } from "./image-type";

const bytes = (text: string) => new TextEncoder().encode(text);

describe("detectImageType", () => {
  it("recognizes PNG and JPEG by signature", () => {
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    expect(detectImageType(png)?.ext).toBe("png");
    expect(detectImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.ext).toBe(
      "jpg"
    );
  });

  it("requires the WEBP marker inside a RIFF container", () => {
    expect(detectImageType(bytes("RIFF0000WEBPVP8 "))?.ext).toBe("webp");
    expect(detectImageType(bytes("RIFF0000WAVEfmt "))).toBeNull();
  });

  it("rejects SVG and HTML whatever they are called", () => {
    expect(detectImageType(bytes("<svg onload=alert(1)>"))).toBeNull();
    expect(detectImageType(bytes("<!doctype html>"))).toBeNull();
  });
});
