// Distances are divided by hand size (wrist -> middle-finger knuckle).
// Velocities are mirrored hand-widths per second, not screen widths per second.
export const GESTURE_CONFIG = {
  minConfidence: 0.55,
  keepConfidence: 0.4,
  calibrationMs: 1500,
  calibrationMaxDrift: 0.06,
  recalibrateAfterLostMs: 5000,
  recoveryMs: 110,
  edgeMargin: 0.035,
  edgeMarginExit: 0.018,
  minHandScale: 0.025,
  minPalmFacing: 0.16,
  minPalmFacingExit: 0.11,
  // Responsive One-Euro filter tuning: keeps stationary noise calm while cutting lag.
  landmarkMinCutoff: 2.4,
  landmarkBeta: 6.5,
  // Dedicated low-latency smoothing for the holographic skeleton visualization.
  visualMinCutoff: 3.2,
  visualBeta: 11.0,
  // Openness 0 (fingers together) -> 1 (fully open). Separate enter/exit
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
  // Thumb-index pinch with separate on/off thresholds (hysteresis).
  pinchOn: 0.3,
  pinchOff: 0.45,
  pinchTapMaxMs: 165,
  doublePinchWindowMs: 380,
  doublePinchCooldownMs: 600,
  pinchRotateGain: 1.45,
  pinchVerticalGain: 1.25,
  pinchRotateMax: 1.1,
  pinchDeadZone: 0.1,
  // Fast movement in either axis, independent of finger pose.
  swipeOn: 4,
  swipeOff: 1.8,
  swipeGain: 0.62,
  swipeVerticalGain: 0.52,
  swipeMax: 4.5,
  swipeInertia: 2.6,
  swipeEnterFrames: 2,
  swipeResponse: 0.76,
  zoomFreezeAfterSwipeMs: 400,
  motionDeadZone: 0.1,
  velocitySmoothing: 0.66,
  velocityReleaseSmoothing: 0.4,
  directionChangeFrames: 2,
  reversalBrake: 14,
  maxJumpPerFrame: 2.5,
  // Camera multipliers applied in CameraRig for natural responsiveness.
  cameraHorizontalGain: 1.8,
  cameraVerticalGain: 1.7,
  cameraZoomSpeed: 1.95,
  // Physical input wins; gestures resume after this pause.
  physicalResumeMs: 1000,
};

export type GestureConfig = typeof GESTURE_CONFIG;
