import { describe, expect, it } from "vitest";

import { clusterSize, expandCityClusters } from "@/lib/city-clusters";

describe("city clusters", () => {
  it("gives large cities more lights than small ones", () => {
    expect(clusterSize(1, 40)).toBeGreaterThan(clusterSize(0.3, 40));
    expect(clusterSize(0.05, 40)).toBe(0);
  });
  it("keeps every satellite on the sphere and dimmer than its city", () => {
    const out = expandCityClusters(
      {
        positions: new Float32Array([0, 0, 1.008]),
        weights: new Float32Array([1]),
        phases: new Float32Array([0]),
        count: 1,
      },
      40,
    );
    expect(out.count).toBe(41);
    for (let i = 1; i < out.count; i++) {
      const r = Math.hypot(
        out.positions[i * 3] ?? 0,
        out.positions[i * 3 + 1] ?? 0,
        out.positions[i * 3 + 2] ?? 0,
      );
      expect(r).toBeCloseTo(1.008, 5);
      expect(out.weights[i] ?? 1).toBeLessThan(1);
    }
  });
});
