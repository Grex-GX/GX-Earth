import { describe, expect, it } from "vitest";

import { isLand, latLngToPixel, latLngToVector, samplePoints } from "@/lib/land-sampling";
import type { LandMask } from "@/lib/land-sampling";

const deg = (d: number): number => (d * Math.PI) / 180;

// 4x2 mask: only the north-east quarter is land.
const mask: LandMask = { width: 4, height: 2, data: new Uint8Array([0, 0, 255, 255, 0, 0, 0, 0]) };

describe("land sampling", () => {
  it("puts longitude 0 on +z and east on +x", () => {
    const [x, , z] = latLngToVector(0, 0);
    expect(z).toBeCloseTo(1);
    expect(latLngToVector(0, deg(90))[0]).toBeCloseTo(1);
    expect(x).toBeCloseTo(0);
  });

  it("maps the north-west corner to pixel 0,0", () => {
    expect(latLngToPixel(deg(89), deg(-179), 4, 2)).toEqual([0, 0]);
  });

  it("reads land from the mask", () => {
    expect(isLand(mask, deg(45), deg(90))).toBe(true);
    expect(isLand(mask, deg(-45), deg(90))).toBe(false);
  });

  it("keeps only land points when asked for land", () => {
    const pts = samplePoints(mask, 2000, true);
    expect(pts.count).toBeGreaterThan(300);
    expect(pts.count).toBeLessThan(700);
    for (let i = 0; i < pts.count; i++) {
      expect(pts.positions[i * 3 + 1]).toBeGreaterThan(0);
      expect(pts.positions[i * 3]).toBeGreaterThan(0);
    }
  });
});
