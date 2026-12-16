// Distances are divided by hand size (wrist → middle-finger knuckle).
// Velocities are mirrored hand-widths per second, not screen widths per second.
export const GESTURE_CONFIG = {
  minConfidence: 0.6,
  keepConfidence: 0.42,
  calibrationMs: 1500,
  calibrationMaxDrift: 0.06,
  recalibrateAfterLostMs: 5000,
  recoveryMs: 140,
  edgeMargin: 0.035,
  edgeMarginExit: 0.018,
  minHandScale: 0.025,
  minPalmFacing: 0.16,
  minPalmFacingExit: 0.11,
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
  zoomEase: 12,
  zoomEnterFrames: 2,
  // C-shape zoom-out (a fist is neutral): no extended finger and fingertips near the palm.
  closedStart: 1.05,
  closedStop: 1.2,
  closedFull: 0.7,
  // A fist (fingertips at the palm) is neutral, with hysteresis.
  fistEnter: 0.6,
  fistExit: 0.64,
  closedGentle: 0.35,
  // A pinch needs at least this many of middle/ring/pinky extended (never a fist).
  pinchMinOtherFingers: 2,
  // Thumb–index pinch with separate on/off thresholds (hysteresis).
  pinchOn: 0.3,
  pinchOff: 0.45,
  pinchTapMaxMs: 250,
  doublePinchWindowMs: 380,
  doublePinchCooldownMs: 600,
  pinchRotateGain: 0.95,
  pinchVerticalGain: 0.75,
  pinchRotateMax: 1.1,
  pinchDeadZone: 0.16,
  // Fast movement in either axis, independent of finger pose.
  swipeOn: 4,
  swipeOff: 1.8,
  swipeGain: 0.6,
  swipeVerticalGain: 0.48,
  swipeMax: 4.5,
  swipeInertia: 2.6,
  swipeEnterFrames: 2,
  swipeResponse: 0.7,
  zoomFreezeAfterSwipeMs: 400,
  motionDeadZone: 0.14,
  velocitySmoothing: 0.55,
  velocityReleaseSmoothing: 0.32,
  directionChangeFrames: 2,
  reversalBrake: 14,
  maxJumpPerFrame: 2.5,
  // Physical input wins; gestures resume after this pause.
  physicalResumeMs: 1000,
};

export type GestureConfig = typeof GESTURE_CONFIG;
