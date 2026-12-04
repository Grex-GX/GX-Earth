// Distances are divided by hand size (wrist → middle-finger knuckle).
// Velocities are mirrored hand-widths per second, not screen widths per second.
export const GESTURE_CONFIG = {
  minConfidence: 0.6,
  calibrationMs: 1500,
  calibrationMaxDrift: 0.06,
  recalibrateAfterLostMs: 5000,
  recoveryMs: 140,
  edgeMargin: 0.035,
  minHandScale: 0.025,
  minPalmFacing: 0.16,
  landmarkMinCutoff: 1.4,
  landmarkBeta: 1.8,
  // Openness 0 (fingers together) → 1 (fully open). Separate enter/exit
  // thresholds and all-four-finger checks reject two/three-finger poses.
  zoomInStart: 0.24,
  zoomInStop: 0.18,
  zoomInFull: 0.85,
  zoomOutStart: 0.09,
  zoomOutStop: 0.14,
  zoomOutFull: 0.02,
  zoomEase: 6,
  zoomEnterFrames: 3,
  // Thumb–index pinch with separate on/off thresholds (hysteresis).
  pinchOn: 0.3,
  pinchOff: 0.45,
  pinchTapMaxMs: 250,
  doublePinchWindowMs: 380,
  doublePinchCooldownMs: 600,
  pinchRotateGain: 0.7,
  pinchVerticalGain: 0.55,
  pinchRotateMax: 0.8,
  pinchDeadZone: 0.16,
  // Fast movement in either axis, independent of finger pose.
  swipeOn: 4,
  swipeOff: 1.8,
  swipeGain: 0.45,
  swipeVerticalGain: 0.36,
  swipeMax: 3.5,
  swipeInertia: 3.2,
  swipeEnterFrames: 2,
  swipeResponse: 0.55,
  zoomFreezeAfterSwipeMs: 400,
  motionDeadZone: 0.14,
  velocitySmoothing: 0.45,
  velocityReleaseSmoothing: 0.32,
  directionChangeFrames: 2,
  reversalBrake: 14,
  maxJumpPerFrame: 2.5,
  // Physical input wins; gestures resume after this pause.
  physicalResumeMs: 1000,
};

export type GestureConfig = typeof GESTURE_CONFIG;
