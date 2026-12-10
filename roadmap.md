# GX SPACE Mobile Landscape and Portrait
- [x] Add touch-phone-only landscape framing with a larger Earth and safe-area-aware lateral HUDs.
- [x] Simplify portrait landing/exploration HUDs so they no longer cover the Earth.
- [x] Make gesture status compact and collapsible while preserving camera controls and cleanup.
- [x] Verify landing/exploration at 16:9, 19.5:9 and portrait, gesture permission states, navigation, desktop parity, lint and tests.

# GX SPACE One-Hand Gesture Control
- [x] Opt-in webcam, MediaPipe one-hand tracking, calibration, zoom/pinch/double pinch/swipe state machine, panel, cleanup and error states.
- [x] Unit tests for gestures; browser check of panel states, camera release and denied permission.
- [x] Stabilize rotation with normalized filtered motion, exclusive states and clean tracking recovery.
- [x] Add stable two-axis pinch/swipe rotation with vertical limits.
- [x] Verify simulated noise/recovery/gesture tests, lint, build and existing physical controls.
- [ ] Physical webcam test and threshold tuning (waits on the user trying it with a real camera).

# GX SPACE Iteration 2.2
- [x] Add population-weighted metropolitan gradient fields while retaining all existing city points and geography.
- [x] Verify full globe, medium/close China, Japan, Europe, mobile, reduced motion, mouse/zoom/navigation, lint/tests and preview; deliver screenshots and report with physical-device and touch/pinch limits.

## GX SPACE 3.3
- [x] Replace diffuse atlas city lighting with distinct population-weighted points from the existing 7,342 places.
- [x] Strengthen the external atmosphere and slightly darken the translucent ocean.
- [x] Reduce country-border and secondary-grid prominence without removing geographic detail.
- [x] Make existing city arcs visible in both modes and connect Shanghai with New York and Madrid.
- [x] Verify desktop, Europe close-up, mobile, connections, controls, lint, tests, and preview build; deliver screenshots and limitations.

## Completed: GX SPACE 3.2
- [x] Build translucent geographic surface with dim opposite-side detail, coastlines, borders, and population-weighted city lights.
- [x] Refine atmosphere, grid, connections, and at most three discreet satellites without changing the HUD.
- [x] Pause automatic spin during manual rotation; preserve navigation, zoom, reduced motion, and adaptive quality.
- [x] Run lint/tests and verify both screens and interactions at desktop/mobile sizes; deliver screenshots and limitations.
- [x] Add sharp vector coastlines and real national borders with mobile-specific geometry.
- [x] Balance ocean transparency, atmospheric rim, urban illumination, grids and geographic connections.
- [x] Verify screens, angles, close zoom and controls; run lint and all tests; deliver screenshots and limitations.
