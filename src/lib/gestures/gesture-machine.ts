import { GESTURE_CONFIG } from "./gesture-config";
import type { GestureConfig } from "./gesture-config";
import { handOpenness, handScale, palmCentre, pinchDistance } from "./hand-metrics";
import type { Landmark } from "./hand-metrics";

export type HandFrame = { landmarks: ReadonlyArray<Landmark>; confidence: number };
export type TrackingStatus = "searching" | "calibrating" | "active" | "lost";
export type GestureName = "none" | "zoom-in" | "zoom-out" | "pinch" | "swipe";

export type GestureOutput = {
  status: TrackingStatus;
  gesture: GestureName;
  // 0..1.
  calibration: number;
  confidence: number;
  openness: number;
  zoomRate: number;
  rotateVelocity: number;
  doublePinch: boolean;
};

export type GestureMachine = { update: (frame: HandFrame | null, nowMs: number) => GestureOutput };

function decay(value: number, rate: number, dt: number): number {
  return value * Math.exp(-rate * dt);
}

export function zoomTarget(openness: number, c: GestureConfig): number {
  if (openness >= c.zoomInStart) {
    return Math.min(1, (openness - c.zoomInStart) / (c.zoomInFull - c.zoomInStart));
  }
  if (openness <= c.zoomOutStart) {
    return -Math.min(1, (c.zoomOutStart - openness) / (c.zoomOutStart - c.zoomOutFull));
  }
  return 0;
}

export function createGestureMachine(c: GestureConfig = GESTURE_CONFIG): GestureMachine {
  let calibrated = false;
  let calibStart = -1;
  let calibAnchor = { x: 0, y: 0 };
  let lastTime = -1;
  let lostSince = -1;
  let lastX = -1;
  let velocity = 0;
  let zoom = 0;
  let swipeVelocity = 0;
  let swiping = false;
  let swipeEnded = -Infinity;
  let pinched = false;
  let pinchStart = 0;
  let lastTapEnd = -Infinity;
  let lastTapWasShort = false;
  let cooldownUntil = -Infinity;
  let suppressPinchRotate = false;

  const output = (
    status: TrackingStatus,
    gesture: GestureName,
    extra: Partial<GestureOutput>,
  ): GestureOutput => ({
    status,
    gesture,
    calibration: calibrated ? 1 : 0,
    confidence: 0,
    openness: 0,
    zoomRate: 0,
    rotateVelocity: 0,
    doublePinch: false,
    ...extra,
  });

  return {
    update(frame, nowMs) {
      const dt = lastTime < 0 ? 0 : Math.min(0.1, Math.max(0, (nowMs - lastTime) / 1000));
      lastTime = nowMs;

      // 1. Tracking lost: freeze new input, let swipe inertia coast down.
      if (frame === null || frame.confidence < c.minConfidence || frame.landmarks.length < 21) {
        zoom = 0;
        velocity = 0;
        lastX = -1;
        pinched = false;
        swiping = false;
        calibStart = -1;
        swipeVelocity = decay(swipeVelocity, c.swipeInertia, dt);
        if (lostSince < 0) {
          lostSince = nowMs;
        }
        if (calibrated && nowMs - lostSince > c.recalibrateAfterLostMs) {
          calibrated = false;
        }
        return output(calibrated ? "lost" : "searching", "none", {
          rotateVelocity: calibrated ? swipeVelocity : 0,
          confidence: frame?.confidence ?? 0,
        });
      }
      lostSince = -1;
      const hand = frame.landmarks;
      const palm = palmCentre(hand);
      // Mirror: moving the hand right moves right on screen.
      const x = 1 - palm.x;
      const openness = handOpenness(hand);

      // Calibration: hold roughly still; no Earth input until it completes.
      if (!calibrated) {
        if (
          calibStart < 0 ||
          Math.hypot(palm.x - calibAnchor.x, palm.y - calibAnchor.y) > c.calibrationMaxDrift
        ) {
          calibStart = nowMs;
          calibAnchor = palm;
        }
        const progress = Math.min(1, (nowMs - calibStart) / c.calibrationMs);
        if (progress < 1 || handScale(hand) <= 1e-3) {
          return output("calibrating", "none", {
            calibration: progress,
            confidence: frame.confidence,
            openness,
          });
        }
        calibrated = true;
        lastX = x;
      }

      // Velocity with outlier rejection and light smoothing.
      if (lastX >= 0 && dt > 0) {
        const jump = x - lastX;
        if (Math.abs(jump) <= c.maxJumpPerFrame) {
          const raw = jump / dt;
          velocity += (raw - velocity) * c.velocitySmoothing;
        }
      }
      lastX = x;

      // 2. Pinch with hysteresis and double pinch.
      const pd = pinchDistance(hand);
      let doublePinch = false;
      if (!pinched && pd < c.pinchOn) {
        pinched = true;
        pinchStart = nowMs;
        suppressPinchRotate = false;
        if (
          lastTapWasShort &&
          nowMs - lastTapEnd <= c.doublePinchWindowMs &&
          nowMs >= cooldownUntil
        ) {
          doublePinch = true;
          suppressPinchRotate = true;
          cooldownUntil = nowMs + c.doublePinchCooldownMs;
          lastTapWasShort = false;
        }
      } else if (pinched && pd > c.pinchOff) {
        pinched = false;
        lastTapWasShort = !suppressPinchRotate && nowMs - pinchStart <= c.pinchTapMaxMs;
        lastTapEnd = nowMs;
      }
      if (pinched) {
        zoom = 0;
        swiping = false;
        swipeVelocity = decay(swipeVelocity, c.swipeInertia * 3, dt);
        const held = nowMs - pinchStart > c.pinchTapMaxMs && !suppressPinchRotate;
        let rotate = 0;
        if (held && Math.abs(velocity) > c.pinchDeadZone) {
          rotate = Math.max(
            -c.pinchRotateMax,
            Math.min(c.pinchRotateMax, velocity * c.pinchRotateGain),
          );
        }
        return output("active", "pinch", {
          confidence: frame.confidence,
          openness,
          rotateVelocity: rotate + swipeVelocity,
          doublePinch,
        });
      }

      // 3. Fast horizontal movement, independent of finger pose.
      const speed = Math.abs(velocity);
      if (!swiping && speed > c.swipeOn) {
        swiping = true;
      } else if (swiping && speed < c.swipeOff) {
        swiping = false;
        swipeEnded = nowMs;
      }
      if (swiping) {
        const target =
          Math.sign(velocity) * Math.min(c.swipeMax, (speed - c.swipeOff) * c.swipeGain);
        swipeVelocity =
          Math.abs(target) > Math.abs(swipeVelocity) ||
          Math.sign(target) !== Math.sign(swipeVelocity)
            ? target
            : decay(swipeVelocity, c.swipeInertia, dt);
        zoom = 0;
        return output("active", "swipe", {
          confidence: frame.confidence,
          openness,
          rotateVelocity: swipeVelocity,
        });
      }
      swipeVelocity = decay(swipeVelocity, c.swipeInertia, dt);

      // 4. Continuous zoom, frozen briefly after a swipe.
      const target = nowMs - swipeEnded < c.zoomFreezeAfterSwipeMs ? 0 : zoomTarget(openness, c);
      zoom += (target - zoom) * (1 - Math.exp(-c.zoomEase * dt));
      let gesture: GestureName = "none";
      if (target > 0) {
        gesture = "zoom-in";
      } else if (target < 0) {
        gesture = "zoom-out";
      }
      return output("active", gesture, {
        confidence: frame.confidence,
        openness,
        zoomRate: zoom,
        rotateVelocity: swipeVelocity,
      });
    },
  };
}
