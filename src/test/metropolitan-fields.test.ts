import { describe, expect, it } from "vitest";

import { createMetropolitanFields } from "@/lib/metropolitan-fields";

describe("metropolitan illumination fields", () => {
  it("keeps geographically separated cities separate and weights brightness by population", () => {
    const result = createMetropolitanFields(
      {
        positions: new Float32Array([0, 0, 1.008, 1.008, 0, 0]),
        weights: new Float32Array([1, 0.1]),
        phases: new Float32Array(2),
        count: 2,
      },
      false,
    );
    expect(result.count).toBe(2);
    expect(result.positions[2]).toBeCloseTo(1.008, 5);
    expect(result.positions[3]).toBeCloseTo(1.008, 5);
    expect(result.strengths[0] ?? 0).toBeGreaterThan((result.strengths[1] ?? 1) * 20);
    expect(result.sizes[0] ?? 0).toBeGreaterThan(result.sizes[1] ?? 1);
  });
  it("merges overlapping urban lights without changing the source points or sphere radius", () => {
    const cities = {
      positions: new Float32Array([0.001, 0, 1.008, 0.002, 0, 1.008]),
      weights: new Float32Array([1, 1]),
      phases: new Float32Array(2),
      count: 2,
    };
    const result = createMetropolitanFields(cities, false);
    expect(result.count).toBe(1);
    expect(cities.count).toBe(2);
    expect(Array.from(cities.positions)).toEqual(
      Array.from(new Float32Array([0.001, 0, 1.008, 0.002, 0, 1.008])),
    );
    expect(Math.hypot(...result.positions)).toBeCloseTo(1.008, 5);
    expect(result.strengths[0]).toBeCloseTo(1 - Math.exp(-0.84), 5);
  });
});
