/** Pixel size of a JPEG or PNG, read from its header. Null for anything else. */
export function imageSize(b: Buffer): { w: number; h: number } | null {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b.length < 4 || b.readUInt16BE(0) !== 0xffd8) return null;
  // A JPEG is a list of segments: FF, type, length. The size is in the "start of frame" segment (C0–CF, but not
  // C4, C8 and CC, which hold other things).
  for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + b.readUInt16BE(i + 2)) {
    const type = b[i + 1];
    if (type >= 0xc0 && type <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(type)) {
      return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    }
  }
  return null;
}
