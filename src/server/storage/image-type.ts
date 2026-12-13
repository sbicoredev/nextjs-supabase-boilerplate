export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

const SIGNATURES = [
  {
    ext: "png",
    mime: "image/png",
    bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  },
  { ext: "jpg", mime: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
  { ext: "webp", mime: "image/webp", bytes: [0x52, 0x49, 0x46, 0x46] },
] as const;

/**
 * The type according to the file's own bytes. The name and Content-Type come
 * from the client and prove nothing. SVG is excluded: it can carry script.
 */
export function detectImageType(data: Uint8Array) {
  const match = SIGNATURES.find(({ bytes }) =>
    bytes.every((byte, index) => data[index] === byte)
  );
  if (!match) {
    return null;
  }
  // RIFF is a container; "WEBP" at offset 8 makes it an image.
  if (
    match.ext === "webp" &&
    String.fromCharCode(...data.slice(8, 12)) !== "WEBP"
  ) {
    return null;
  }
  return { ext: match.ext, mime: match.mime };
}
