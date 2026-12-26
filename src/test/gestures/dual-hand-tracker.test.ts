import { describe, expect, it } from "vitest";

import {
  createDualHandTracker,
  normalizeCameraHandedness,
} from "@/lib/gestures/dual-hand-tracker";
import { syntheticHand } from "./synthetic-hand";

describe("dual hand tracker", () => {
  it("maps raw unmirrored MediaPipe handedness labels directly to physical hand sides", () => {
    expect(normalizeCameraHandedness("Left")).toBe("left");
    expect(normalizeCameraHandedness("Right")).toBe("right");
    expect(normalizeCameraHandedness("unknown")).toBeNull();
  });

  it("tracks a single hand and assigns it as the primary control hand", () => {
    const tracker = createDualHandTracker();
    const out = tracker.update(
      [{ landmarks: syntheticHand({ x: 0.7 }), handedness: "Left", confidence: 0.92 }],
      33,
    );
    expect(out.handCount).toBe(1);
    expect(out.leftDetected).toBe(true);
    expect(out.rightDetected).toBe(false);
    expect(out.primarySide).toBe("left");
    expect(out.hands[0]?.landmarks).toHaveLength(21);
    expect(out.primaryRawFrame).not.toBeNull();
  });

  it("tracks both hands simultaneously with distinct 21-landmark skeletons", () => {
    const tracker = createDualHandTracker();
    const out = tracker.update(
      [
        { landmarks: syntheticHand({ x: 0.72 }), handedness: "Left", confidence: 0.95 },
        { landmarks: syntheticHand({ x: 0.28 }), handedness: "Right", confidence: 0.94 },
      ],
      33,
    );
    expect(out.handCount).toBe(2);
    expect(out.leftDetected).toBe(true);
    expect(out.rightDetected).toBe(true);
    expect(out.primarySide).toBe("right");
    expect(out.hands.map((h) => h.side)).toEqual(["left", "right"]);
    expect(out.hands.every((h) => h.landmarks.length === 21)).toBe(true);
    expect(out.hands.filter((h) => h.role === "control")).toHaveLength(1);
  });

  it("maintains left/right identities when hands cross and MediaPipe labels flicker", () => {
    const tracker = createDualHandTracker();
    let t = 0;
    // Left hand moves left -> right (raw X: 0.75 -> 0.25), Right hand moves right -> left (0.25 -> 0.75).
    for (let i = 0; i < 8; i += 1) {
      t += 33;
      const leftX = 0.75 - i * 0.06;
      const rightX = 0.25 + i * 0.06;
      // Intentionally flip array order and inject ambiguous/swapped low-confidence labels mid-crossing.
      const crossing = i >= 3 && i <= 5;
      const out = tracker.update(
        [
          {
            landmarks: syntheticHand({ x: rightX }),
            handedness: crossing ? "Left" : "Right",
            confidence: crossing ? 0.65 : 0.94,
          },
          {
            landmarks: syntheticHand({ x: leftX }),
            handedness: crossing ? "Right" : "Left",
            confidence: crossing ? 0.65 : 0.94,
          },
        ],
        t,
      );
      const left = out.hands.find((h) => h.side === "left");
      const right = out.hands.find((h) => h.side === "right");
      expect(left).toBeDefined();
      expect(right).toBeDefined();
      expect(left?.palm.x ?? -1).toBeCloseTo(leftX, 1);
      expect(right?.palm.x ?? -1).toBeCloseTo(rightX, 1);
    }
  });

  it("emits a clean zeroing handoff frame when the primary hand leaves while the other stays", () => {
    const tracker = createDualHandTracker();
    const both = tracker.update(
      [
        { landmarks: syntheticHand({ x: 0.72 }), handedness: "Left", confidence: 0.95 },
        { landmarks: syntheticHand({ x: 0.28 }), handedness: "Right", confidence: 0.95 },
      ],
      33,
    );
    expect(both.primarySide).toBe("right");
    expect(both.primaryRawFrame).not.toBeNull();

    // Primary (right) leaves frame; left remains. First frame emits null to stop inertia.
    const handoff = tracker.update(
      [{ landmarks: syntheticHand({ x: 0.72 }), handedness: "Left", confidence: 0.95 }],
      66,
    );
    expect(handoff.handCount).toBe(1);
    expect(handoff.leftDetected).toBe(true);
    expect(handoff.primarySide).toBe("left");
    expect(handoff.primaryRawFrame).toBeNull();

    // Next frame resumes clean control with the left hand.
    const resumed = tracker.update(
      [{ landmarks: syntheticHand({ x: 0.71 }), handedness: "Left", confidence: 0.95 }],
      99,
    );
    expect(resumed.primarySide).toBe("left");
    expect(resumed.primaryRawFrame).not.toBeNull();
  });

  it("self-corrects a single hand locked to the wrong side without dropping control", () => {
    const tracker = createDualHandTracker();
    // Frame 1: physical left hand enters with a wrong MediaPipe "Right" label -> starts on "right".
    const initial = tracker.update(
      [{ landmarks: syntheticHand({ x: 0.7 }), handedness: "Right", confidence: 0.8 }],
      33,
    );
    expect(initial.rightDetected).toBe(true);
    expect(initial.primarySide).toBe("right");

    // Subsequent confident frames report physical left ("Left").
    let last = initial;
    for (let i = 1; i <= 3; i += 1) {
      last = tracker.update(
        [{ landmarks: syntheticHand({ x: 0.7 - i * 0.005 }), handedness: "Left", confidence: 0.94 }],
        33 * (i + 1),
      );
      expect(last.primaryRawFrame).not.toBeNull();
    }
    expect(last.handCount).toBe(1);
    expect(last.leftDetected).toBe(true);
    expect(last.rightDetected).toBe(false);
    expect(last.primarySide).toBe("left");
  });

  it("ignores brief handedness flickers on a steady single hand", () => {
    const tracker = createDualHandTracker();
    let t = 0;
    for (let i = 0; i < 8; i += 1) {
      t += 33;
      const out = tracker.update(
        [{ landmarks: syntheticHand({ x: 0.7 }), handedness: "Left", confidence: 0.95 }],
        t,
      );
      expect(out.leftDetected).toBe(true);
    }
    // Two-frame flicker to the opposite label must not flip L -> R.
    for (let i = 0; i < 2; i += 1) {
      t += 33;
      const out = tracker.update(
        [{ landmarks: syntheticHand({ x: 0.7 }), handedness: "Right", confidence: 0.9 }],
        t,
      );
      expect(out.leftDetected).toBe(true);
      expect(out.rightDetected).toBe(false);
      expect(out.primarySide).toBe("left");
    }
  });

  it("uses mirrored screen position as tie-breaker when initial handedness confidence is low", () => {
    const tracker = createDualHandTracker();
    const out = tracker.update(
      [{ landmarks: syntheticHand({ x: 0.72 }), handedness: "Right", confidence: 0.58 }],
      33,
    );
    expect(out.handCount).toBe(1);
    expect(out.leftDetected).toBe(true);
    expect(out.rightDetected).toBe(false);
    expect(out.primarySide).toBe("left");
  });
});
