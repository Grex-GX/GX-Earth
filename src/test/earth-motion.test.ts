import { describe, expect, it } from "vitest";

import {
  automaticRotationDelta,
  computeTargetRotationVelocity,
  stepSmoothRotationVelocity,
} from "@/lib/earth-motion";
import { EARTH_SPIN, HOLOGRAPHIC_SATELLITE_COUNT } from "@/lib/earth-config";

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

describe("Configurable Earth rotation physics", () => {
  it("maps 0%, 100%, and 300% speed percentages and direction accurately around EARTH_SPIN", () => {
    const base = {
      autoRotate: true,
      paused: false,
      interacting: false,
      reducedMotion: false,
    };
    expect(
      computeTargetRotationVelocity(EARTH_SPIN, {
        ...base,
        speedPercent: 100,
        direction: "counterclockwise",
      }),
    ).toBeCloseTo(EARTH_SPIN, 6);
    expect(
      computeTargetRotationVelocity(EARTH_SPIN, {
        ...base,
        speedPercent: 0,
        direction: "counterclockwise",
      }),
    ).toBe(0);
    expect(
      computeTargetRotationVelocity(EARTH_SPIN, {
        ...base,
        speedPercent: 300,
        direction: "counterclockwise",
      }),
    ).toBeCloseTo(EARTH_SPIN * 3, 6);
    expect(
      computeTargetRotationVelocity(EARTH_SPIN, {
        ...base,
        speedPercent: 150,
        direction: "clockwise",
      }),
    ).toBeCloseTo(-EARTH_SPIN * 1.5, 6);
    expect(
      computeTargetRotationVelocity(EARTH_SPIN, {
        ...base,
        speedPercent: 999,
        direction: "counterclockwise",
      }),
    ).toBeCloseTo(EARTH_SPIN * 3, 6);
  });

  it("stops rotation when autoRotate is off, paused, interacting, or reduced motion is active", () => {
    const active = {
      autoRotate: true,
      speedPercent: 120,
      direction: "counterclockwise" as const,
      paused: false,
      interacting: false,
      reducedMotion: false,
    };
    expect(computeTargetRotationVelocity(EARTH_SPIN, { ...active, autoRotate: false })).toBe(0);
    expect(computeTargetRotationVelocity(EARTH_SPIN, { ...active, paused: true })).toBe(0);
    expect(computeTargetRotationVelocity(EARTH_SPIN, { ...active, interacting: true })).toBe(0);
    expect(computeTargetRotationVelocity(EARTH_SPIN, { ...active, reducedMotion: true })).toBe(0);
  });

  it("smoothly reverses velocity across frames and snaps instantly on manual interaction", () => {
    const start = EARTH_SPIN;
    const target = -EARTH_SPIN;
    let vel = start;
    const samples: Array<number> = [];
    for (let i = 0; i < 24; i += 1) {
      vel = stepSmoothRotationVelocity(vel, target, 0.05, false);
      samples.push(vel);
    }
    expect(samples[0] ?? 0).toBeLessThan(start);
    expect(samples[0] ?? 0).toBeGreaterThan(target);
    expect(samples.some((v) => v > 0)).toBe(true);
    expect(samples.some((v) => v < 0)).toBe(true);
    expect(vel).toBeCloseTo(target, 3);
    expect(stepSmoothRotationVelocity(vel, 0, 0.05, true)).toBe(0);
  });
});
