// Packed Natural Earth line segments: four float counts, then XYZ positions.
export type GeographicLines = {
  coasts: Float32Array;
  borders: Float32Array;
};

export function decodeGeographicLines(buffer: ArrayBuffer, compact: boolean): GeographicLines {
  if (buffer.byteLength < 16 || buffer.byteLength % 4 !== 0) {
    throw new Error("Invalid geographic line data");
  }
  const header = new DataView(buffer);
  const counts = [0, 4, 8, 12].map((offset) => header.getUint32(offset, true));
  if (counts.some((count) => count % 6 !== 0)) {
    throw new Error("Incomplete geographic line segment");
  }
  if (16 + counts.reduce((sum, count) => sum + count, 0) * 4 !== buffer.byteLength) {
    throw new Error("Truncated geographic line data");
  }
  const desktopCoasts = counts[0] ?? 0;
  const desktopBorders = counts[1] ?? 0;
  const coastCount = compact ? (counts[2] ?? 0) : desktopCoasts;
  const borderCount = compact ? (counts[3] ?? 0) : desktopBorders;
  const offset = compact ? 16 + (desktopCoasts + desktopBorders) * 4 : 16;
  return {
    coasts: new Float32Array(buffer, offset, coastCount),
    borders: new Float32Array(buffer, offset + coastCount * 4, borderCount),
  };
}
