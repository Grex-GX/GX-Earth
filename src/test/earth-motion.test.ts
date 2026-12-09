import { describe, expect, it } from "vitest";

import { automaticRotationDelta } from "@/lib/earth-motion";
import { HOLOGRAPHIC_SATELLITE_COUNT, isMobileLandscape } from "@/lib/earth-config";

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

describe("Mobile landscape framing", () => {
  it("supports common 16:9 and 19.5:9 touch-phone sizes", () => {
    expect(isMobileLandscape(640, 360, true)).toBe(true);
    expect(isMobileLandscape(844, 390, true)).toBe(true);
  });

  it("keeps portrait phones on the existing layout", () => {
    expect(isMobileLandscape(390, 844, true)).toBe(false);
  });

  it("never activates the phone layout with a fine pointer", () => {
    expect(isMobileLandscape(844, 390, false)).toBe(false);
  });

  it("keeps desktop viewports on the existing layout", () => {
    expect(isMobileLandscape(1440, 900, true)).toBe(false);
  });
});
