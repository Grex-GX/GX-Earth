// All gesture thresholds in one place. Distances are divided by hand size
// (wrist → middle-finger knuckle), speeds are mirrored screen widths per second.
export const GESTURE_CONFIG = {
  minConfidence: 0.6,
  calibrationMs: 1500,
  calibrationMaxDrift: 0.06,
  recalibrateAfterLostMs: 5000,
  // Openness 0 (fingers together) → 1 (fully open). Neutral band sits low so a
  // relaxed, semi-open hand already zooms in gently.
  zoomInStart: 0.22,
  zoomInFull: 0.85,
  zoomOutStart: 0.1,
  zoomOutFull: 0.02,
  zoomEase: 6,
  // Thumb–index pinch with separate on/off thresholds (hysteresis).
  pinchOn: 0.3,
  pinchOff: 0.45,
  pinchTapMaxMs: 250,
  doublePinchWindowMs: 380,
  doublePinchCooldownMs: 600,
  pinchRotateGain: 1.6,
  pinchRotateMax: 0.8,
  pinchDeadZone: 0.03,
  // Fast horizontal movement, any finger pose.
  swipeOn: 0.8,
  swipeOff: 0.35,
  swipeGain: 2.4,
  swipeMax: 3.5,
  swipeInertia: 2.2,
  zoomFreezeAfterSwipeMs: 400,
  velocitySmoothing: 0.45,
  maxJumpPerFrame: 0.25,
  // Physical input wins; gestures resume after this pause.
  physicalResumeMs: 1000,
};

export type GestureConfig = typeof GESTURE_CONFIG;
