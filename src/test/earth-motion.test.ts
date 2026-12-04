import { describe, expect, it } from "vitest";

import { automaticRotationDelta } from "@/lib/earth-motion";
import { HOLOGRAPHIC_SATELLITE_COUNT } from "@/lib/earth-config";

describe("Earth interaction rules", () => {
  it("pauses automatic rotation while the user is rotating", () => {
    expect(automaticRotationDelta(0.05, 0.05, true, false)).toBe(0);
  });
  it("resumes automatic rotation after manual interaction", () => {
    expect(automaticRotationDelta(0.05, 0.05, false, false)).toBeCloseTo(0.0025);
  });
  it("disables automatic rotation with reduced motion", () => {
    expect(automaticRotationDelta(0.05, 0.05, false, true)).toBe(0);
  });
  it("limits the main holographic visualization to three satellites", () => {
    expect(HOLOGRAPHIC_SATELLITE_COUNT).toBe(3);
  });
});
