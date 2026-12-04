# GX SPACE — One-Hand Gesture Control (first version)

Add webcam hand control for the existing Earth, without touching its look, HUD or current mouse/touch/scroll controls.

## What exists today (inspected)
- `CameraRig` owns the camera: OrbitControls (drag rotate, wheel/pinch zoom, min/max distance) and the per-frame framing stepper.
- `HoloEarth` owns the automatic spin; it pauses while the shared `interacting` flag is on.
- There are no keyboard controls in the app today (nothing to preserve there beyond the buttons' normal focus/Enter behaviour).
- No hand-tracking code or MediaPipe dependency yet.

## Where it appears
- A compact Gesture Control panel on the exploration screen only, small, in a spare corner (desktop: right side above Surface Scan; mobile: a small toggle that opens the panel over the bottom HUD). Landing screen unchanged.
- Panel: LED (grey off, blue searching/calibrating, cyan active, red error), status label (CAMERA OFF, INITIALIZING, SEARCHING FOR HAND, CALIBRATING, GESTURE CONTROL ACTIVE, HAND NOT DETECTED, CAMERA ERROR), current gesture, confidence %, tiny mirrored camera preview with a subtle scan line, ACTIVATE CAMERA / STOP TRACKING.
- Brief cyan ring flash in the panel when a double pinch is recognized.

## Camera safety
- Camera never starts by itself; only after ACTIVATE CAMERA.
- Frames are processed locally; nothing is uploaded, recorded or stored. The detection model file is downloaded once from Google's public MediaPipe host.
- STOP TRACKING, leaving the exploration screen, or closing the page stops the loop and releases every camera track.
- Clear messages for permission denied, no camera, and model load failure.
- Calibration: hand held still ~1.5 s → records neutral openness, hand size and pinch threshold. No Earth movement until done.
- Hand lost: all inputs zero immediately; any swipe spin coasts down smoothly; returns to SEARCHING then resumes without recalibrating (recalibrates if lost > 5 s).

## Gestures (priority order)
1. Tracking off/lost → no input.
2. Pinch (thumb–index tip distance relative to hand size, with separate on/off thresholds): blocks zoom. Holding pinch + moving horizontally rotates the Earth slowly and precisely. Release stops.
   Double pinch: two pinches each shorter than ~250 ms with a real release between, second starting within ~380 ms (adjustable). Rotation from those brief pinches is suppressed. Triggers the selection hook: there are no selectable cities/regions yet, so today it only shows the feedback flash and does nothing else; the hook is ready for future targets.
3. Fast swipe (palm-centre horizontal speed above a threshold, any finger pose; only an active pinch takes precedence): spins the Earth in the same direction, proportional to speed, capped at a max; decelerates with inertia when the hand stops. Zoom is frozen during and shortly after a swipe.
4. Zoom: continuous openness 0..1 from fingertip spread and fingertip-to-palm distances. Calibration only adjusts for hand size; the neutral band is narrow and sits just below a relaxed hand, so relaxed/semi-open hands already zoom in gently and zoom grows progressively up to a fully open hand. Fingers together → zoom out, stronger the closer they are. Smoothly eased, never jumps; stops at existing zoom limits.
5. Neutral → nothing.
Landmarks are smoothed with an adaptive filter (light smoothing when moving fast so swipes don't lag). Left and right hands both work; confidence below a threshold counts as lost.

## Earth integration
- Gesture rotation turns the camera around the Earth through the existing OrbitControls (same object mouse drag uses), so there is no second camera state; zoom changes the same camera distance clamped to the existing min/max.
- While a gesture is driving, the shared `interacting` flag pauses auto-spin, exactly like a mouse drag; it resumes after.
- Mouse and touch stay enabled while tracking. Last input wins: when you touch, drag or scroll, gesture input pauses at once (shown as PHYSICAL CONTROL in the panel) and resumes ~1 s after the physical input ends. No simultaneous conflicting inputs, no need to stop the camera to switch.
- The landing/explore camera transitions keep their priority: gestures are ignored while a transition is easing.

## Testing
Automated (unit tests, no camera): openness for open, relaxed, fingers-together hands; pinch hysteresis; double pinch accepted / long pinch rejected / no release rejected; swipe threshold, direction, speed cap and inertia decay; zoom eases and respects limits; hand loss zeroes input; calibration emits nothing. Browser check: panel states, permission-denied and no-camera errors (fake camera via Chromium), STOP releases tracks, mouse controls still work after stopping.
Physical webcam: I cannot test it here (no real camera or hand in the sandbox). The report will say so plainly; you'll need to try the gestures yourself and I'll tune thresholds from your feedback.

## Known limitations
- Thresholds are first guesses until tested with a real hand and lighting.
- Double pinch has no target yet, by design for this first version.
- Older phones may run detection slower; processing drops to a lower camera resolution and fewer detections per second when frames are slow.

## Technical details
- Dependency: `@mediapipe/tasks-vision` (HandLandmarker, GPU delegate with CPU fallback, numHands 1, VIDEO mode). WASM + `hand_landmarker.task` loaded from the official CDN/storage URLs on activation only (dynamic import, browser-only).
- New pure logic in `src/lib/gestures/` (unit-tested, no DOM): `hand-metrics.ts` (openness, pinch distance, palm centre, hand scale), `smoothing.ts` (one-euro filter), `gesture-machine.ts` (state machine, hysteresis, cooldowns, double pinch, swipe velocity + inertia), `gesture-config.ts` (all thresholds).
- `src/lib/gestures/gesture-input.ts`: a plain mutable object `{ rotateVelocity, zoomRate, active }` shared by ref — the tracker writes, `CameraRig` reads in its existing useFrame. No per-frame React state.
- `src/components/gesture/useHandTracker.ts`: getUserMedia, one requestVideoFrameCallback loop, adaptive resolution (640×480 → 320×240), full cleanup; React state updated only when status/gesture label changes (confidence throttled to ~4 Hz).
- `src/components/gesture/GesturePanel.tsx` UI.
- Edited: `CameraRig.tsx` (apply gesture input via OrbitControls azimuth + clamped distance; pause gesture input while OrbitControls reports physical interaction), `EarthScene.tsx` / `index.tsx` (pass the shared input ref), `ExplorationOverlay.tsx` (mount panel), `AGENTS.md`, project memory (hand tracking now in scope), `roadmap.md`.
- Tests in `src/test/gestures/*.test.ts` with synthetic 21-landmark hands.
- Not touched: shaders, city lights, ocean, borders, atmosphere, orbits, HUD layout.
