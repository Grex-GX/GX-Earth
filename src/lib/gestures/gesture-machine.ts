import { GESTURE_CONFIG } from "./gesture-config";
import type { GestureConfig } from "./gesture-config";
import {
  extendedFingerCount,
  fingerExtension,
  fingertipPalmDistance,
  handOpenness,
  handScale,
  palmCentre,
  palmFacing,
  pinchDistance,
} from "./hand-metrics";
import type { Landmark, PalmPoint } from "./hand-metrics";
import { createHandSmoother } from "./smoothing";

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
  rotateVerticalVelocity: number;
  doublePinch: boolean;
  landmarks: ReadonlyArray<Landmark> | null;
};

export type GestureMachine = {
  update: (frame: HandFrame | null, nowMs: number, suspended?: boolean) => GestureOutput;
};

type AxisVelocity = { value: number; pendingSign: number; pendingFrames: number };
type Rotation = { x: number; y: number };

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

// C-shape: tighter C → faster zoom-out. A fist never reaches here.
export function closedZoomTarget(tipPalm: number, c: GestureConfig): number {
  const t = Math.min(1, Math.max(0, (c.closedStart - tipPalm) / (c.closedStart - c.closedFull)));
  return -(c.closedGentle + (1 - c.closedGentle) * t);
}

export function createGestureMachine(c: GestureConfig = GESTURE_CONFIG): GestureMachine {
  const smoother = createHandSmoother(c.landmarkMinCutoff, c.landmarkBeta);
  let calibrated = c.calibrationMs <= 0;
  let everActive = false;
  let calibStart = -1;
  let calibAnchor = { x: 0, y: 0 };
  let lastTime = -1;
  let lostSince = -1;
  let recoveryUntil = -Infinity;
  let lastPosition: PalmPoint | null = null;
  const velocityX: AxisVelocity = { value: 0, pendingSign: 0, pendingFrames: 0 };
  const velocityY: AxisVelocity = { value: 0, pendingSign: 0, pendingFrames: 0 };
  let rotation: Rotation = { x: 0, y: 0 };
  let zoom = 0;
  let state: GestureName = "none";
  let candidate: GestureName = "none";
  let candidateFrames = 0;
  let swipeEnded = -Infinity;
  let pinched = false;
  let pinchStart = 0;
  let lastTapEnd = -Infinity;
  let lastTapWasShort = false;
  let cooldownUntil = -Infinity;
  let suppressPinchRotate = false;
  let hadValidFrame = false;
  let wasUnambiguous = false;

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
    rotateVerticalVelocity: 0,
    doublePinch: false,
    landmarks: null,
    ...extra,
  });

  const resetAxis = (axis: AxisVelocity): void => {
    axis.value = 0;
    axis.pendingSign = 0;
    axis.pendingFrames = 0;
  };

  const resetMotion = (): void => {
    lastPosition = null;
    resetAxis(velocityX);
    resetAxis(velocityY);
    rotation = { x: 0, y: 0 };
    zoom = 0;
    state = "none";
    candidate = "none";
    candidateFrames = 0;
  };

  const updateAxis = (axis: AxisVelocity, raw: number, dt: number): number => {
    const target = Math.abs(raw) < c.motionDeadZone ? 0 : raw;
    const reversing =
      Math.abs(axis.value) > c.motionDeadZone &&
      Math.abs(target) > c.motionDeadZone &&
      Math.sign(target) !== Math.sign(axis.value);
    if (reversing) {
      if (axis.pendingSign === Math.sign(target)) {
        axis.pendingFrames += 1;
      } else {
        axis.pendingSign = Math.sign(target);
        axis.pendingFrames = 1;
      }
      if (axis.pendingFrames < c.directionChangeFrames) {
        axis.value = decay(axis.value, c.reversalBrake, dt);
        return axis.value;
      }
    } else {
      axis.pendingSign = 0;
      axis.pendingFrames = 0;
    }
    const response =
      Math.abs(target) > Math.abs(axis.value) ? c.velocitySmoothing : c.velocityReleaseSmoothing;
    axis.value += (target - axis.value) * response;
    if (Math.abs(axis.value) < c.motionDeadZone * 0.5) {
      axis.value = 0;
    }
    return axis.value;
  };

  const pinchRotation = (velocity: number, gain: number): number => {
    if (Math.abs(velocity) <= c.pinchDeadZone) {
      return 0;
    }
    const magnitude = (Math.abs(velocity) - c.pinchDeadZone) * gain;
    return Math.sign(velocity) * Math.min(c.pinchRotateMax, magnitude);
  };

  const swipeRotation = (velocity: number, gain: number): number => {
    const speed = Math.abs(velocity);
    if (speed <= c.swipeOff) {
      return 0;
    }
    return Math.sign(velocity) * Math.min(c.swipeMax, (speed - c.swipeOff) * gain);
  };

  return {
    update(frame, nowMs, suspended = false) {
      const dt = lastTime < 0 ? 0 : Math.min(0.1, Math.max(0, (nowMs - lastTime) / 1000));
      lastTime = nowMs;

      // Loss is a hard stop: no stale zoom, pinch or swipe may coast into recovery.
      const confidenceThreshold = hadValidFrame ? c.keepConfidence : c.minConfidence;
      if (
        frame === null ||
        frame.confidence < confidenceThreshold ||
        frame.landmarks.length < 21
      ) {
        resetMotion();
        pinched = false;
        lastTapWasShort = false;
        hadValidFrame = false;
        wasUnambiguous = false;
        smoother.reset();
        if (lostSince < 0) {
          lostSince = nowMs;
        }
        if (c.calibrationMs > 0 && calibrated && nowMs - lostSince > c.recalibrateAfterLostMs) {
          calibrated = false;
          calibStart = -1;
        }
        return output(everActive ? "lost" : "searching", "none", {
          confidence: frame?.confidence ?? 0,
        });
      }

      hadValidFrame = true;
      const returning = lostSince >= 0;
      if (returning) {
        lostSince = -1;
        recoveryUntil = nowMs + c.recoveryMs;
        resetMotion();
      }
      const hand = smoother.sample(frame.landmarks, nowMs);
      const palm = palmCentre(hand);
      // Mirror both axes: hand right/up produces positive screen-directed motion.
      const position = { x: 1 - palm.x, y: 1 - palm.y };
      const scale = handScale(hand);
      const openness = handOpenness(hand);
      const facing = palmFacing(hand);
      const margin = wasUnambiguous ? c.edgeMarginExit : c.edgeMargin;
      const minFacing = wasUnambiguous ? c.minPalmFacingExit : c.minPalmFacing;
      const inside =
        palm.x >= margin && palm.x <= 1 - margin && palm.y >= margin && palm.y <= 1 - margin;
      const unambiguous = inside && scale >= c.minHandScale && facing >= minFacing;
      wasUnambiguous = unambiguous;

      if (!unambiguous) {
        resetMotion();
        pinched = false;
        recoveryUntil = nowMs + c.recoveryMs;
        if (!calibrated) {
          calibStart = -1;
        }
        return output(calibrated ? "active" : "calibrating", "none", {
          confidence: frame.confidence,
          openness,
          landmarks: hand,
        });
      }

      if (!calibrated) {
        if (c.calibrationMs > 0) {
          if (
            calibStart < 0 ||
            Math.hypot(palm.x - calibAnchor.x, palm.y - calibAnchor.y) > c.calibrationMaxDrift
          ) {
            calibStart = nowMs;
            calibAnchor = palm;
          }
          const progress = Math.min(1, (nowMs - calibStart) / c.calibrationMs);
          if (progress < 1) {
            return output("calibrating", "none", {
              calibration: progress,
              confidence: frame.confidence,
              openness,
              landmarks: hand,
            });
          }
        }
        calibrated = true;
        everActive = true;
        resetMotion();
        lastPosition = position;
        return output("active", "none", {
          confidence: frame.confidence,
          openness,
          landmarks: hand,
        });
      }
      everActive = true;

      // Mouse/touch suspension clears recognition without disabling tracking.
      if (suspended) {
        resetMotion();
        pinched = false;
        lastPosition = position;
        return output("active", "none", {
          confidence: frame.confidence,
          openness,
          landmarks: hand,
        });
      }

      if (nowMs < recoveryUntil) {
        resetMotion();
        pinched = false;
        lastPosition = position;
        return output("active", "none", {
          confidence: frame.confidence,
          openness,
          landmarks: hand,
        });
      }

      if (lastPosition !== null && dt > 0) {
        const jump = Math.hypot(position.x - lastPosition.x, position.y - lastPosition.y) / scale;
        if (jump > c.maxJumpPerFrame) {
          resetMotion();
          recoveryUntil = nowMs + c.recoveryMs;
          return output("active", "none", {
            confidence: frame.confidence,
            openness,
            landmarks: hand,
          });
        }
        const rawX = (position.x - lastPosition.x) / scale / dt;
        const rawY = (position.y - lastPosition.y) / scale / dt;
        updateAxis(velocityX, rawX, dt);
        updateAxis(velocityY, rawY, dt);
      }
      lastPosition = position;

      // Pinch has priority. Release is an immediate neutral frame with zero motion.
      // Raw thumb/index distance keeps taps responsive; on/off hysteresis rejects noise.
      const pd = pinchDistance(frame.landmarks);
      // A fist also brings thumb and index together: pinch requires the other fingers extended.
      let others = 0;
      for (let finger = 1; finger < 4; finger += 1) {
        // Raw landmarks, like the pinch distance, so a fast curl cannot lag into a pinch.
        others +=
          fingerExtension(hand, finger) >= 0.45 && fingerExtension(frame.landmarks, finger) >= 0.45
            ? 1
            : 0;
      }
      const pinchPose = others >= c.pinchMinOtherFingers;
      let doublePinch = false;
      let releasedPinch = false;
      if (pinched && !pinchPose) {
        // Curling into a fist ends the pinch without counting as a tap.
        pinched = false;
        releasedPinch = true;
        lastTapWasShort = false;
      } else if (!pinched && pinchPose && pd < c.pinchOn) {
        pinched = true;
        pinchStart = nowMs;
        suppressPinchRotate = false;
        rotation = { x: 0, y: 0 };
        zoom = 0;
        resetAxis(velocityX);
        resetAxis(velocityY);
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
        releasedPinch = true;
        lastTapWasShort = !suppressPinchRotate && nowMs - pinchStart <= c.pinchTapMaxMs;
        lastTapEnd = nowMs;
      }
      if (releasedPinch) {
        resetMotion();
        lastPosition = position;
        return output("active", "none", {
          confidence: frame.confidence,
          openness,
          landmarks: hand,
        });
      }
      if (pinched) {
        state = "pinch";
        candidate = "none";
        candidateFrames = 0;
        zoom = 0;
        rotation = { x: 0, y: 0 };
        const held = nowMs - pinchStart > c.pinchTapMaxMs && !suppressPinchRotate;
        return output("active", "pinch", {
          confidence: frame.confidence,
          openness,
          rotateVelocity: held ? pinchRotation(velocityX.value, c.pinchRotateGain) : 0,
          rotateVerticalVelocity: held
            ? pinchRotation(velocityY.value, c.pinchVerticalGain)
            : 0,
          doublePinch,
          landmarks: hand,
        });
      }

      const speed = Math.hypot(velocityX.value, velocityY.value);
      const swipeResponse = 1 - Math.exp(-c.swipeResponse * 60 * dt);

      // An active swipe either follows deliberate motion or decays to a full stop.
      if (state === "swipe") {
        if (speed > c.swipeOff) {
          swipeEnded = -Infinity;
          const targetX = swipeRotation(velocityX.value, c.swipeGain);
          const targetY = swipeRotation(velocityY.value, c.swipeVerticalGain);
          rotation.x += (targetX - rotation.x) * swipeResponse;
          rotation.y += (targetY - rotation.y) * swipeResponse;
        } else {
          if (!Number.isFinite(swipeEnded)) {
            swipeEnded = nowMs;
          }
          rotation.x = decay(rotation.x, c.swipeInertia, dt);
          rotation.y = decay(rotation.y, c.swipeInertia, dt);
        }
        const settled = Math.hypot(rotation.x, rotation.y) < 0.025;
        if (!settled || nowMs - swipeEnded < c.zoomFreezeAfterSwipeMs) {
          return output("active", "swipe", {
            confidence: frame.confidence,
            openness,
            rotateVelocity: rotation.x,
            rotateVerticalVelocity: rotation.y,
            landmarks: hand,
          });
        }
        resetMotion();
        lastPosition = position;
      }

      // Swipe entry requires consecutive fast frames and excludes every other mode.
      if (speed > c.swipeOn) {
        candidateFrames = candidate === "swipe" ? candidateFrames + 1 : 1;
        candidate = "swipe";
        state = "none";
        zoom = 0;
        rotation = { x: 0, y: 0 };
        if (candidateFrames < c.swipeEnterFrames) {
          return output("active", "none", {
            confidence: frame.confidence,
            openness,
            landmarks: hand,
          });
        }
        state = "swipe";
        candidate = "none";
        candidateFrames = 0;
        swipeEnded = -Infinity;
        rotation.x = swipeRotation(velocityX.value, c.swipeGain) * swipeResponse;
        rotation.y = swipeRotation(velocityY.value, c.swipeVerticalGain) * swipeResponse;
        return output("active", "swipe", {
          confidence: frame.confidence,
          openness,
          rotateVelocity: rotation.x,
          rotateVerticalVelocity: rotation.y,
          landmarks: hand,
        });
      }
      if (candidate === "swipe") {
        candidate = "none";
        candidateFrames = 0;
      }

      // Zoom in: four extended, spread fingers. Zoom out: no extended finger and
      // fingertips in the C-shape band (a fist is neutral). Anything between does nothing.
      const fingers = extendedFingerCount(hand);
      const tipPalm = fingertipPalmDistance(hand);
      let desired: GestureName = "none";
      const zoomAllowed = nowMs - swipeEnded >= c.zoomFreezeAfterSwipeMs;
      const opened = state === "zoom-in" ? openness > c.zoomInStop : openness >= c.zoomInStart;
      const closed =
        state === "zoom-out"
          ? tipPalm < c.closedStop && tipPalm > c.fistEnter
          : tipPalm <= c.closedStart && tipPalm >= c.fistExit;
      // Raw landmarks too, so closing into a fist never passes through the C band.
      const rawTipPalm = fingertipPalmDistance(frame.landmarks);
      const fistNow = rawTipPalm < c.fistEnter;
      if (zoomAllowed && fingers === 4 && opened) {
        desired = "zoom-in";
      } else if (zoomAllowed && fingers === 0 && closed && !fistNow) {
        desired = "zoom-out";
      }

      if (desired === state) {
        candidate = "none";
        candidateFrames = 0;
      } else {
        zoom = 0;
        rotation = { x: 0, y: 0 };
        if (desired === "none") {
          state = "none";
          candidate = "none";
          candidateFrames = 0;
        } else {
          candidateFrames = candidate === desired ? candidateFrames + 1 : 1;
          candidate = desired;
          state = candidateFrames >= c.zoomEnterFrames ? desired : "none";
        }
      }

      if (state === "zoom-in" || state === "zoom-out") {
        const target =
          state === "zoom-in" ? Math.max(0, zoomTarget(openness, c)) : closedZoomTarget(tipPalm, c);
        zoom += (target - zoom) * (1 - Math.exp(-c.zoomEase * dt));
        return output("active", state, {
          confidence: frame.confidence,
          openness,
          zoomRate: zoom,
          landmarks: hand,
        });
      }
      return output("active", "none", {
        confidence: frame.confidence,
        openness,
        landmarks: hand,
      });
    },
  };
}
