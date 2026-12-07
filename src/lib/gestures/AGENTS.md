# Gesture rules

- Hand tracking: pure gesture logic in `src/lib/gestures/` (unit-tested with synthetic landmarks); `useHandTracker` owns webcam + MediaPipe and writes a mutable `GestureInput` that only `CameraRig` reads per frame. Its WASM CDN version must equal the pinned package. Why: tracking stays independent of rendering; JS/WASM must match.
- Gestures move the same camera as OrbitControls, clamped to its zoom limits; physical mouse/touch input wins and pauses gestures for `physicalResumeMs`. Why: one camera state, no conflicting inputs, easy switching.
- Gesture classes: zoom-in needs four extended fingers; zoom-out needs none extended plus fingertips in the C-shape band of `fingertipPalmDistance`; a fist is neutral; pinch needs ≥2 of middle/ring/pinky extended on raw and filtered landmarks. Why: a fist must never read as a pinch, ambiguous poses do nothing.
