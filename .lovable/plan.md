# GX EARTH — rebuild from screenshots, responsive from the start

Recreate the two screens from the screenshots in this project, matching the desktop look, with a portrait-first mobile layout for each. Exactly two screens, one shared 3D Earth scene, no duplicate renderers.

## Screen 1 — Landing
- Full-screen black/deep-navy space background, faint stars, thin cyan corner brackets.
- Top: GX EARTH logo (eye-orbit icon, "GX" white + "EARTH" cyan), subtitle "PLANETARY EXPLORATION SYSTEM".
- Center: large rotating 3D Earth with electric-blue atmospheric glow, thin tilted orbit ring with a moving satellite dot.
- Large title as in the reference: label "LIVE PLANETARY MODEL", "EXPLORE" (white) / "EARTH" (cyan), tagline "One planet. Infinite perspective."
- Side readouts LAT 34.0522° N / LNG 118.2437° W — decorative demo values, labelled as a demo, not live positioning.
- Bottom: large bracketed **ENTER ↗** button (label stays "ENTER"), "● SYSTEM ONLINE", "01 / 01".
- ENTER animates the camera into the Earth and switches to the exploration screen.

## Screen 2 — Earth exploration
- Earth enlarged, bleeding off the frame, slowly rotating.
- Top-left logo, top-right "● GLOBAL FEED ACTIVE" (decorative status).
- Left: "GX / ORBITAL VIEW", big "Planet Earth", "LIVE ATMOSPHERIC VISUALIZATION · 12,742 KM DIAMETER".
- Bottom-right: SURFACE SCAN bar animating to 87.3% (decorative demo value).
- Bottom-left: "← EXIT ORBIT" animates back to the landing screen.

## Mobile (portrait, 390 × 844)
- Landing: logo top, large stacked title, Earth sized to screen width, orbit ring scaled, LAT/LNG in a compact row above a full-width ENTER button, status row at bottom; safe-area aware.
- Exploration: Earth in the upper part; title, details and scan bar in a bottom glass panel; EXIT ORBIT as a clear tap target; feed status top-right.
- Touch: drag to rotate and pinch to zoom (clamped min/max distance) on both screens; no hover-only controls.

## Visual identity
Black, deep navy, electric blue and cyan palette; futuristic white display typography (Orbitron-style, wide tracking) for headings; small caps HUD labels.

## Performance
- Desktop: full quality (high-res textures, clouds, atmosphere, antialiasing, pixel ratio up to 2).
- Mobile: adaptive quality — capped pixel ratio, fewer stars, lower-res textures, drei PerformanceMonitor to step quality down if frame rate drops.

## Scope
Earth experience only. No Solar System, hand tracking, authentication or backend.

## Technical details
- Framework: the project's existing setup is TanStack Start (it was the starter), so it is kept as-is — nothing is replaced. The 3D page uses `ssr: false` since WebGL is browser-only.
- 3D: three + @react-three/fiber + @react-three/drei (React 19 compatible majors).
- Structure:
  - `src/components/earth/` — `EarthScene` (Canvas, lights, Lightformer environment, stars), `Earth` (day texture, clouds, fresnel atmosphere), `OrbitRing`, `CameraRig` (single useFrame for transitions + OrbitControls with rotate/pinch zoom), `useQualityTier`.
  - `src/components/hud/` — `Logo`, `CornerBrackets`, `LandingOverlay`, `ExplorationOverlay`, `EnterButton`, `ScanBar`, `StatusDot`.
  - `src/lib/earth-config.ts` — named constants (camera distances, rotation speeds, demo values).
  - `src/routes/index.tsx` — holds the `landing | exploring` state, renders one `EarthScene` under the active overlay.
- Earth textures: CC0/NASA-derived, stored in the project; no remote HDR.
- Layout via Tailwind breakpoints; camera distance/Earth offset from viewport aspect.
- Semantic color tokens in src/styles.css; fonts linked in the root head; page title/description set.
- Verify both screens at 1440×900 and 390×844 with screenshots.
