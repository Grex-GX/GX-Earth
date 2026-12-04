import { describe, expect, it } from "vitest";

import { decodeGeographicLines } from "@/lib/geographic-lines";

function fixture(): ArrayBuffer {
  const buffer = new ArrayBuffer(16 + 24 * 4);
  const header = new DataView(buffer);
  for (const offset of [0, 4, 8, 12]) {
    header.setUint32(offset, 6, true);
  }
  new Float32Array(buffer, 16).set([
    0, 0, 1, 1, 0, 0,
    0, 1, 0, 0, 0, 1,
    0, 0, -1, -1, 0, 0,
    0, -1, 0, 0, 0, -1,
  ]);
  return buffer;
}

describe("geographic line geometry", () => {
  it("keeps desktop coastlines and borders in separate buffers", () => {
    const lines = decodeGeographicLines(fixture(), false);
    expect(Array.from(lines.coasts)).toEqual([0, 0, 1, 1, 0, 0]);
    expect(Array.from(lines.borders)).toEqual([0, 1, 0, 0, 0, 1]);
  });
  it("selects the mobile geometry without duplicating desktop vertices", () => {
    const lines = decodeGeographicLines(fixture(), true);
    expect(Array.from(lines.coasts)).toEqual([0, 0, -1, -1, 0, 0]);
    expect(Array.from(lines.borders)).toEqual([0, -1, 0, 0, 0, -1]);
  });
  it("rejects truncated data instead of creating corrupted geographic segments", () => {
    expect(() => decodeGeographicLines(fixture().slice(0, -4), false)).toThrow("Truncated");
  });
  it("rejects incomplete XYZ endpoint pairs", () => {
    const buffer = fixture();
    new DataView(buffer).setUint32(0, 5, true);
    expect(() => decodeGeographicLines(buffer, false)).toThrow("Incomplete");
  });
});