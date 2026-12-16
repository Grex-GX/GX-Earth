import { describe, expect, it } from "vitest";

import {
  FINGERTIP_INDICES,
  HAND_CONNECTIONS,
  projectLandmarkToCanvas,
} from "@/lib/gestures/hand-skeleton";

describe("hand skeleton projection and topology", () => {
  it("defines valid 21-landmark anatomical bone connections", () => {
    expect(HAND_CONNECTIONS.length).toBe(23);
    for (const [a, b] of HAND_CONNECTIONS) {
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThan(21);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThan(21);
      expect(a).not.toBe(b);
    }
    expect(FINGERTIP_INDICES).toEqual([4, 8, 12, 16, 20]);
  });

  it("mirrors X and preserves aspect crop for object-cover video overlays", () => {
    // 640x480 (4:3) video inside a 200x100 (2:1) preview container:
    // scale = max(200/640, 100/480) = 0.3125 -> rendered 200x150, cropped 25px top & bottom.
    const center = projectLandmarkToCanvas({ x: 0.5, y: 0.5, z: 0 }, 640, 480, 200, 100, true);
    expect(center.x).toBeCloseTo(100);
    expect(center.y).toBeCloseTo(50);

    const topRightRaw = projectLandmarkToCanvas({ x: 0.2, y: 0, z: 0 }, 640, 480, 200, 100, true);
    expect(topRightRaw.x).toBeCloseTo(160);
    expect(topRightRaw.y).toBeCloseTo(-25);

    const unmirrored = projectLandmarkToCanvas(
      { x: 0.2, y: 0.5, z: 0 },
      640,
      480,
      200,
      100,
      false,
    );
    expect(unmirrored.x).toBeCloseTo(40);
  });
});
