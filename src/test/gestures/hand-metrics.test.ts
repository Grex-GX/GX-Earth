import { describe, expect, it } from "vitest";

import { GESTURE_CONFIG } from "@/lib/gestures/gesture-config";
import { zoomTarget } from "@/lib/gestures/gesture-machine";
import {
  handOpenness,
  handScale,
  normalizeLandmarksAspect,
  pinchDistance,
} from "@/lib/gestures/hand-metrics";
import { syntheticHand } from "./synthetic-hand";

describe("hand openness", () => {
  it("zooms in for a fully open hand", () => {
    expect(
      zoomTarget(handOpenness(syntheticHand({ spread: 0.3 })), GESTURE_CONFIG),
    ).toBeGreaterThan(0.7);
  });

  it("zooms in gently for a relaxed, semi-open hand", () => {
    const relaxed = zoomTarget(
      handOpenness(syntheticHand({ extension: 0.7, spread: 0.12 })),
      GESTURE_CONFIG,
    );
    const open = zoomTarget(handOpenness(syntheticHand({ spread: 0.3 })), GESTURE_CONFIG);
    expect(relaxed).toBeGreaterThan(0);
    expect(relaxed).toBeLessThan(open);
  });

  it("zooms out when fingers are together, even if straight", () => {
    expect(zoomTarget(handOpenness(syntheticHand({ spread: -0.05 })), GESTURE_CONFIG)).toBeLessThan(
      0,
    );
  });

  it("zooms out harder the closer the fingers", () => {
    const near = handOpenness(syntheticHand({ spread: -0.02 }));
    const touching = handOpenness(syntheticHand({ spread: -0.08, extension: 0.4 }));
    expect(touching).toBeLessThanOrEqual(near);
  });

  it("measures a thumb-index pinch", () => {
    expect(pinchDistance(syntheticHand({ pinch: true }))).toBeLessThan(GESTURE_CONFIG.pinchOn);
    expect(pinchDistance(syntheticHand({}))).toBeGreaterThan(GESTURE_CONFIG.pinchOff);
  });

  it("restores isotropic proportions for portrait camera streams inside [0, 1]", () => {
    const square = syntheticHand({ spread: 0.3 });
    const portraitWidth = 270;
    const portraitHeight = 480;
    const stretchX = portraitHeight / portraitWidth;
    const portraitRaw = square.map((p) => ({
      x: 0.5 + (p.x - 0.5) * stretchX,
      y: p.y,
      z: p.z * stretchX,
    }));
    const normalized = normalizeLandmarksAspect(portraitRaw, portraitWidth, portraitHeight);
    expect(handScale(normalized)).toBeCloseTo(handScale(square), 4);
    expect(handOpenness(normalized)).toBeCloseTo(handOpenness(square), 4);
    for (const p of normalized) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(1);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(1);
    }
  });
});
