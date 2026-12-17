import { describe, expect, it } from "vitest";

import {
  FINGERTIP_INDICES,
  HAND_CONNECTIONS,
  RING_NODE_INDICES,
  projectLandmarkToCanvas,
} from "@/lib/gestures/hand-skeleton";

describe("hand skeleton projection and topology", () => {
  it("defines 20 anatomical rays from wrist and hollow ring indices", () => {
    expect(HAND_CONNECTIONS.length).toBe(20);
    for (const [a, b] of HAND_CONNECTIONS) {
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThan(21);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThan(21);
      expect(a).not.toBe(b);
    }
    expect(FINGERTIP_INDICES).toEqual([4, 8, 12, 16, 20]);
    expect(RING_NODE_INDICES).toEqual([0, 4, 8, 12, 16, 20]);
  });

  it("mirrors X and preserves aspect ratio for contain and cover fits", () => {
    // 640x480 (4:3) source inside a 200x100 (2:1) canvas:
    // contain -> scale = min(200/640, 100/480) = 100/480 -> rendered 133.33x100, offsetX = 33.33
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

    // cover -> scale = max(200/640, 100/480) = 0.3125 -> rendered 200x150, offsetY = -25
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
});
