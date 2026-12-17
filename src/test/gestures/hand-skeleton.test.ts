import { describe, expect, it } from "vitest";

import { buildHandMaskSpec } from "@/lib/gestures/hand-isolation";
import {
  FINGERTIP_INDICES,
  HAND_CONNECTIONS,
  HAND_SKELETON_STYLE,
  projectLandmarkToCanvas,
} from "@/lib/gestures/hand-skeleton";
import { syntheticHand } from "./synthetic-hand";

describe("hand skeleton projection, style config, and anatomical mask", () => {
  it("defines 20 anatomical rays and centralized uniform style parameters", () => {
    expect(HAND_CONNECTIONS.length).toBe(20);
    for (const [a, b] of HAND_CONNECTIONS) {
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThan(21);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThan(21);
      expect(a).not.toBe(b);
    }
    expect(FINGERTIP_INDICES).toEqual([4, 8, 12, 16, 20]);
    expect(HAND_SKELETON_STYLE.landmarkRadius).toBeGreaterThan(0);
    expect(HAND_SKELETON_STYLE.lineWidth).toBeGreaterThan(0);
    expect(HAND_SKELETON_STYLE.glowBlur).toBeGreaterThan(0);
  });

  it("mirrors X and preserves aspect ratio for contain and cover fits", () => {
    const containCenter = projectLandmarkToCanvas(
      { x: 0.5, y: 0.5, z: 0 },
      640,
      480,
      200,
      100,
      true,
      "contain",
    );
    expect(containCenter.x).toBeCloseTo(100);
    expect(containCenter.y).toBeCloseTo(50);

    const coverTopRightRaw = projectLandmarkToCanvas(
      { x: 0.2, y: 0, z: 0 },
      640,
      480,
      200,
      100,
      true,
      "cover",
    );
    expect(coverTopRightRaw.x).toBeCloseTo(160);
    expect(coverTopRightRaw.y).toBeCloseTo(-25);

    const unmirrored = projectLandmarkToCanvas(
      { x: 0.2, y: 0.5, z: 0 },
      640,
      480,
      200,
      100,
      false,
      "cover",
    );
    expect(unmirrored.x).toBeCloseTo(40);
  });

  it("builds a tight palm + 15-segment finger mask strictly around 21 landmarks", () => {
    const landmarks = syntheticHand({ x: 0.5, y: 0.65, size: 1.2 });
    const points = landmarks.map((lm) =>
      projectLandmarkToCanvas(lm, 480, 360, 240, 140, true, "contain"),
    );
    const spec = buildHandMaskSpec(points);
    expect(spec).not.toBeNull();
    expect(spec?.palmPolygon).toHaveLength(7);
    expect(spec?.capsules).toHaveLength(15);
    expect(spec?.palmScalePx ?? 0).toBeGreaterThan(12);
    expect(spec?.featherPx ?? 0).toBeGreaterThan(0);
  });
});
