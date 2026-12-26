import { describe, expect, it } from "vitest";

import { GESTURE_CONFIG } from "@/lib/gestures/gesture-config";
import { createGestureMachine } from "@/lib/gestures/gesture-machine";
import type { GestureMachine, GestureOutput, HandFrame } from "@/lib/gestures/gesture-machine";
import { nextGesturePolarAngle, nextZoomDistance } from "@/lib/gestures/gesture-input";
import { normalizeLandmarksAspect } from "@/lib/gestures/hand-metrics";
import { syntheticHand } from "./synthetic-hand";

const FRAME = 33;
const neutral = syntheticHand({ extension: 0.6, spread: 0.1 });

type Run = { out: GestureOutput; t: number; all: Array<GestureOutput> };
type Calibrated = { machine: GestureMachine; t: number };

function frame(landmarks = neutral): HandFrame {
  return { landmarks, confidence: 0.95 };
}

function run(
  machine: GestureMachine,
  t: number,
  count: number,
  make: (i: number) => HandFrame | null,
): Run {
  const all: Array<GestureOutput> = [];
  let time = t;
  for (let i = 0; i < count; i += 1) {
    time += FRAME;
    all.push(machine.update(make(i), time));
  }
  const out = all.at(-1);
  if (out === undefined) {
    throw new Error("no frames");
  }
  return { out, t: time, all };
}

function calibrated(): Calibrated {
  const machine = createGestureMachine();
  const { t } = run(machine, 0, 60, () => frame());
  return { machine, t };
}

function peakSwipe(step: number, size = 1): number {
  const { machine, t } = calibrated();
  const { all } = run(machine, t, 8, (i) =>
    frame(syntheticHand({ spread: 0.3, size, x: 0.5 - i * step })),
  );
  return all.reduce((m, o) => (Math.abs(o.rotateVelocity) > Math.abs(m) ? o.rotateVelocity : m), 0);
}

describe("gesture machine", () => {
  it("activates immediately with default config and still supports explicit calibrationMs", () => {
    const instant = createGestureMachine();
    const first = instant.update(frame(syntheticHand({ spread: 0.3 })), FRAME);
    expect(first.status).toBe("active");
    expect(first.calibration).toBe(1);
    const activeZoom = run(instant, FRAME, 4, () => frame(syntheticHand({ spread: 0.45 })));
    expect(activeZoom.out.gesture).toBe("zoom-in");
    expect(activeZoom.out.zoomRate).toBeGreaterThan(0);

    const gated = createGestureMachine({ ...GESTURE_CONFIG, calibrationMs: 1500 });
    const { all } = run(gated, 0, 40, () => frame(syntheticHand({ spread: 0.3 })));
    expect(
      all.every(
        (o) =>
          o.status === "calibrating" &&
          o.zoomRate === 0 &&
          o.rotateVelocity === 0 &&
          o.rotateVerticalVelocity === 0,
      ),
    ).toBe(true);
  });

  it("relaxed hands zoom progressively and fully open hands zoom faster", () => {
    const relaxed = calibrated();
    const relaxedRun = run(relaxed.machine, relaxed.t, 30, () =>
      frame(syntheticHand({ spread: 0.3 })),
    );
    const rates = relaxedRun.all.map((o) => o.zoomRate);
    const first = rates.find((rate) => rate > 0) ?? 0;
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(0.3);
    expect(relaxedRun.out.zoomRate).toBeGreaterThan(first);

    const open = calibrated();
    const openRun = run(open.machine, open.t, 30, () =>
      frame(syntheticHand({ spread: 0.65 })),
    );
    expect(openRun.out.zoomRate).toBeGreaterThan(relaxedRun.out.zoomRate);
  });

  it("a fist is neutral and a C-shaped hand zooms out", () => {
    const fist = calibrated();
    const fistRun = run(fist.machine, fist.t, 20, () =>
      frame(syntheticHand({ extension: 0, spread: 0.05 })),
    );
    expect(fistRun.all.every((o) => o.gesture === "none" && o.zoomRate === 0)).toBe(true);

    const c = calibrated();
    const cRun = run(c.machine, c.t, 20, () =>
      frame(syntheticHand({ extension: 0.3, spread: 0.05 })),
    );
    expect(cRun.out.gesture).toBe("zoom-out");
    expect(cRun.out.zoomRate).toBeLessThan(0);

    const gathered = calibrated();
    const gatheredRun = run(gathered.machine, gathered.t, 20, () =>
      frame(syntheticHand({ spread: -0.06 })),
    );
    expect(gatheredRun.all.every((o) => o.zoomRate === 0)).toBe(true);
  });

  it("a fist with thumb on the index is never a pinch", () => {
    const { machine, t } = calibrated();
    const { all } = run(machine, t, 25, (i) =>
      frame(syntheticHand({ extension: 0, pinch: true, x: 0.5 - i * 0.004 })),
    );
    expect(all.every((o) => o.gesture !== "pinch" && o.rotateVelocity === 0)).toBe(true);
  });

  it("moving a pinched hand up turns the globe up and down turns it down", () => {
    const up = calibrated();
    const upRun = run(up.machine, up.t, 30, (i) =>
      frame(syntheticHand({ pinch: true, y: 0.8 - i * 0.004 })),
    );
    expect(upRun.out.rotateVerticalVelocity).toBeGreaterThan(0);
    const down = calibrated();
    const downRun = run(down.machine, down.t, 30, (i) =>
      frame(syntheticHand({ pinch: true, y: 0.6 + i * 0.004 })),
    );
    expect(downRun.out.rotateVerticalVelocity).toBeLessThan(0);
    // Positive (upward) velocity lowers the camera so the globe's surface rolls upward.
    expect(nextGesturePolarAngle(1.5, 1, 0.1, 0.5, 2.5)).toBeGreaterThan(1.5);
  });

  it("raising only two or three fingers is ambiguous and never zooms", () => {
    for (const extensions of [[1, 1, 0, 0], [1, 1, 1, 0]]) {
      const { machine, t } = calibrated();
      const { all } = run(machine, t, 25, () =>
        frame(syntheticHand({ extensions, spread: 0.65 })),
      );
      expect(all.every((o) => o.gesture === "none" && o.zoomRate === 0)).toBe(true);
    }
  });

  it("a stationary hand with landmark noise produces no intentional input", () => {
    const { machine, t } = calibrated();
    const { all } = run(machine, t, 45, (i) =>
      frame(
        neutral.map((landmark, index) => ({
          ...landmark,
          x: landmark.x + Math.sin(i * 1.7 + index) * 0.0008,
          y: landmark.y + Math.cos(i * 1.3 + index) * 0.0008,
        })),
      ),
    );
    expect(
      all.every(
        (o) =>
          o.rotateVelocity === 0 && o.rotateVerticalVelocity === 0 && o.zoomRate === 0,
      ),
    ).toBe(true);
  });

  it("held pinch rotates slowly on both axes and never zooms", () => {
    const horizontal = calibrated();
    const horizontalRun = run(horizontal.machine, horizontal.t, 30, (i) =>
      frame(syntheticHand({ pinch: true, spread: 0.3, x: 0.5 - i * 0.004 })),
    );
    const late = horizontalRun.all.slice(12);
    expect(late.every((o) => o.gesture === "pinch" && o.zoomRate === 0)).toBe(true);
    expect(late.every((o) => o.rotateVelocity > 0 && o.rotateVelocity <= 1.1)).toBe(true);

    const vertical = calibrated();
    const verticalRun = run(vertical.machine, vertical.t, 30, (i) =>
      frame(syntheticHand({ pinch: true, spread: 0.3, y: 0.8 - i * 0.004 })),
    );
    expect(verticalRun.out.rotateVerticalVelocity).toBeGreaterThan(0);
    expect(verticalRun.out.rotateVelocity).toBe(0);
    expect(verticalRun.out.zoomRate).toBe(0);
  });

  it("two short pinches with a release between are a double pinch", () => {
    const { machine, t } = calibrated();
    const tap = (start: number): Run => {
      const down = run(machine, start, 4, () => frame(syntheticHand({ pinch: true })));
      return run(machine, down.t, 3, () => frame());
    };
    const first = tap(t);
    const second = run(machine, first.t, 2, () => frame(syntheticHand({ pinch: true })));
    expect(first.all.some((o) => o.doublePinch)).toBe(false);
    expect(second.all.some((o) => o.doublePinch)).toBe(true);
    expect(second.all.every((o) => o.rotateVelocity === 0)).toBe(true);
  });

  it("one long pinch, or two without a release, is not a double pinch", () => {
    const { machine, t } = calibrated();
    const long = run(machine, t, 40, () => frame(syntheticHand({ pinch: true })));
    expect(long.all.some((o) => o.doublePinch)).toBe(false);
    const after = run(machine, long.t, 3, () => frame());
    const again = run(machine, after.t, 3, () => frame(syntheticHand({ pinch: true })));
    expect(again.all.some((o) => o.doublePinch)).toBe(false);
  });

  it("pinch release immediately clears rotation and zoom", () => {
    const { machine, t } = calibrated();
    const pinched = run(machine, t, 30, (i) =>
      frame(syntheticHand({ pinch: true, spread: 0.3, x: 0.5 - i * 0.004 })),
    );
    const released = machine.update(frame(neutral), pinched.t + FRAME);
    expect(released.gesture).toBe("none");
    expect(released.rotateVelocity).toBe(0);
    expect(released.rotateVerticalVelocity).toBe(0);
    expect(released.zoomRate).toBe(0);
  });

  it("fast swipes follow direction and speed, remain capped, and support vertical motion", () => {
    const right = peakSwipe(0.04);
    const fasterRight = peakSwipe(0.07);
    expect(right).toBeGreaterThan(0);
    expect(peakSwipe(-0.04)).toBeLessThan(0);
    expect(fasterRight).toBeGreaterThan(right);
    expect(peakSwipe(0.2)).toBeLessThanOrEqual(4.5);

    const { machine, t } = calibrated();
    const vertical = run(machine, t, 8, (i) =>
      frame(syntheticHand({ spread: 0.3, y: 0.8 - i * 0.05 })),
    );
    expect(vertical.out.gesture).toBe("swipe");
    expect(vertical.out.rotateVerticalVelocity).toBeGreaterThan(0);
    expect(vertical.out.zoomRate).toBe(0);
  });

  it("normalizes swipe speed relative to hand size", () => {
    const small = Math.abs(peakSwipe(0.04, 1));
    const large = Math.abs(peakSwipe(0.08, 2));
    expect(large / small).toBeGreaterThan(0.55);
    expect(large / small).toBeLessThan(1.45);
  });

  it("does not reverse rotation from one contradictory frame", () => {
    const { machine, t } = calibrated();
    const right = run(machine, t, 8, (i) =>
      frame(syntheticHand({ spread: 0.3, x: 0.5 - i * 0.04 })),
    );
    const reversal = machine.update(
      frame(syntheticHand({ spread: 0.3, x: 0.22 })),
      right.t + FRAME,
    );
    expect(reversal.rotateVelocity).toBeGreaterThanOrEqual(0);
    const confirmed = run(machine, right.t + FRAME, 5, (i) =>
      frame(syntheticHand({ spread: 0.3, x: 0.22 + i * 0.04 })),
    );
    expect(confirmed.out.rotateVelocity).toBeLessThan(0);
  });

  it("ignores small slow movements and keeps zoom off during a swipe", () => {
    const { machine, t } = calibrated();
    const slow = run(machine, t, 20, (i) =>
      frame(syntheticHand({ extension: 0.6, spread: 0.1, x: 0.5 - i * 0.003 })),
    );
    expect(slow.all.every((o) => o.gesture !== "swipe")).toBe(true);
    const fast = run(machine, slow.t, 6, (i) =>
      frame(syntheticHand({ spread: 0.3, x: 0.44 - i * 0.05 })),
    );
    expect(fast.all.filter((o) => o.gesture === "swipe").every((o) => o.zoomRate === 0)).toBe(true);
  });

  it("rotation decelerates smoothly after a deliberate swipe stops", () => {
    const { machine, t } = calibrated();
    const fast = run(machine, t, 6, (i) =>
      frame(syntheticHand({ extension: 0.6, spread: 0.1, x: 0.5 - i * 0.05 })),
    );
    const stop = run(machine, fast.t, 30, () =>
      frame(syntheticHand({ extension: 0.6, spread: 0.1, x: 0.25 })),
    );
    const speeds = stop.all.map((o) => o.rotateVelocity);
    expect(speeds.at(-1) ?? 1).toBeLessThan(0.3 * (speeds[2] ?? 0));
    expect(speeds.slice(3).every((v, i) => v <= (speeds[i + 2] ?? 0) + 1e-9)).toBe(true);
  });

  it("tracking loss immediately zeroes every input and recovery cannot jump", () => {
    const { machine, t } = calibrated();
    const fast = run(machine, t, 8, (i) =>
      frame(syntheticHand({ spread: 0.3, x: 0.5 - i * 0.05 })),
    );
    const lost = run(machine, fast.t, 3, () => null);
    expect(
      lost.all.every(
        (o) =>
          o.status === "lost" &&
          o.zoomRate === 0 &&
          o.rotateVelocity === 0 &&
          o.rotateVerticalVelocity === 0,
      ),
    ).toBe(true);
    const recovered = run(machine, lost.t, 6, () =>
      frame(syntheticHand({ extension: 0.6, spread: 0.1, x: 0.1 })),
    );
    expect(recovered.all[0]?.status).toBe("active");
    expect(
      recovered.all.every(
        (o) => o.zoomRate === 0 && o.rotateVelocity === 0 && o.rotateVerticalVelocity === 0,
      ),
    ).toBe(true);
  });

  it("physical control suspension clears gestures without disabling tracking", () => {
    const { machine, t } = calibrated();
    const open = run(machine, t, 20, () => frame(syntheticHand({ spread: 0.3 })));
    expect(open.out.zoomRate).toBeGreaterThan(0);
    const suspended = machine.update(frame(syntheticHand({ spread: 0.3 })), open.t + FRAME, true);
    expect(suspended.status).toBe("active");
    expect(suspended.gesture).toBe("none");
    expect(suspended.zoomRate).toBe(0);
    expect(suspended.rotateVelocity).toBe(0);
  });

  it("zoom and rotation are mutually exclusive across changing hand poses", () => {
    const { machine, t } = calibrated();
    const mixed = run(machine, t, 45, (i) => {
      if (i < 12) {
        return frame(syntheticHand({ spread: 0.5 }));
      }
      if (i < 25) {
        return frame(syntheticHand({ pinch: true, x: 0.5 - i * 0.003 }));
      }
      return frame(syntheticHand({ extension: 0.3, spread: 0.05 }));
    });
    expect(
      mixed.all.every(
        (o) =>
          o.zoomRate === 0 || (o.rotateVelocity === 0 && o.rotateVerticalVelocity === 0),
      ),
    ).toBe(true);
  });

  it("preserves zoom limits and clamps vertical gesture rotation", () => {
    expect(nextZoomDistance(1.6, 1, 1, 2, 1.5, 14)).toBe(1.5);
    expect(nextZoomDistance(13, -1, 1, 2, 1.5, 14)).toBe(14);
    expect(nextGesturePolarAngle(0.4, -10, 1, 0.5, 2.5)).toBe(0.5);
    expect(nextGesturePolarAngle(2.4, 10, 1, 0.5, 2.5)).toBe(2.5);
  });

  it("maintains active gesture through minor confidence dips and zeroes on hard drop", () => {
    const { machine, t } = calibrated();
    const open = run(machine, t, 10, () => frame(syntheticHand({ spread: 0.45 })));
    expect(open.out.gesture).toBe("zoom-in");

    // Confidence dip to 0.5 stays above keepConfidence (0.42), preserving smooth tracking.
    const dipped = machine.update(
      { landmarks: syntheticHand({ spread: 0.45 }), confidence: 0.5 },
      open.t + FRAME,
    );
    expect(dipped.status).toBe("active");
    expect(dipped.gesture).toBe("zoom-in");
    expect(dipped.landmarks).toHaveLength(21);

    // Dropping below keepConfidence triggers immediate hard stop and clears landmarks.
    const dropped = machine.update(
      { landmarks: syntheticHand({ spread: 0.45 }), confidence: 0.3 },
      open.t + FRAME * 2,
    );
    expect(dropped.status).toBe("lost");
    expect(dropped.zoomRate).toBe(0);
    expect(dropped.landmarks).toBeNull();
  });

  it("exposes 21 smoothed landmarks while tracking and clears them when lost", () => {
    const { machine, t } = calibrated();
    const active = machine.update(frame(syntheticHand({ spread: 0.25 })), t + FRAME);
    expect(active.status).toBe("active");
    expect(active.landmarks).toHaveLength(21);
    const lost = machine.update(null, t + FRAME * 2);
    expect(lost.status).toBe("lost");
    expect(lost.landmarks).toBeNull();
  });

  it("triggers calibration, zoom-in, pinch rotation, and swipe from portrait-stretched streams", () => {
    const portraitW = 270;
    const portraitH = 480;
    const stretchX = portraitH / portraitW;
    const toPortraitNormalized = (hand: ReturnType<typeof syntheticHand>) =>
      normalizeLandmarksAspect(
        hand.map((p) => ({
          x: 0.5 + (p.x - 0.5) * stretchX,
          y: p.y,
          z: p.z * stretchX,
        })),
        portraitW,
        portraitH,
      );

    const machine = createGestureMachine();
    const cal = run(machine, 0, 50, () => frame(toPortraitNormalized(neutral)));
    expect(cal.out.status).toBe("active");

    const zoomIn = run(machine, cal.t, 12, () =>
      frame(toPortraitNormalized(syntheticHand({ spread: 0.4 }))),
    );
    expect(zoomIn.out.gesture).toBe("zoom-in");
    expect(zoomIn.out.zoomRate).toBeGreaterThan(0);

    const pinchMove = run(machine, zoomIn.t, 14, (i) =>
      frame(toPortraitNormalized(syntheticHand({ pinch: true, x: 0.5 - i * 0.01 }))),
    );
    expect(pinchMove.out.gesture).toBe("pinch");
    expect(pinchMove.out.rotateVelocity).toBeGreaterThan(0);

    const swipeMove = run(machine, pinchMove.t, 8, (i) =>
      frame(toPortraitNormalized(syntheticHand({ extension: 0.6, spread: 0.1, x: 0.5 - i * 0.045 }))),
    );
    expect(swipeMove.all.some((o) => o.gesture === "swipe")).toBe(true);
  });
});
