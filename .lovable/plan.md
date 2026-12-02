# GX SPACE 2.0 — Holographic Earth

Replace the realistic textured Earth with a real 3D holographic point-cloud Earth, rebrand to GX SPACE, and keep both screens, the camera transitions, controls and mobile layouts as they are.

## What exists today (inspected)
- `EarthScene` — one Canvas: lights, Lightformer environment, stars, PerformanceMonitor, `Earth`, `OrbitRing`, `CameraRig`.
- `Earth` + `Atmosphere` — realistic day/normal/cloud textures with a fresnel glow. This is what gets replaced.
- `CameraRig` — the single per-frame stepper for distance and screen shift, plus OrbitControls (drag rotate, wheel/pinch zoom, clamped). Reused unchanged except for small tuning.
- `useQualityTier` — desktop/mobile tiers from pointer type and width. Extended.
- `LandingOverlay`, `ExplorationOverlay`, `Logo`, `ScanBar`, `StatusDot`, `CornerBrackets` — HUD. Only text/colour changes.
- `src/lib/earth-config.ts` — all tuning constants. Extended.
- `index.tsx` — `landing | exploring` mode and `data-scene-ready`. Unchanged.

## The holographic Earth (one planet, two looks)
One `HoloEarth` group, built once, used on both screens. A single `detail` value (0 on landing, 1 while exploring) eases with the camera and drives every layer, so the planet never swaps — it gains detail.

Layers:
1. Dark translucent core sphere — near-black navy with a faint fresnel edge.
2. Land point cloud — dots placed on an even sphere distribution (Fibonacci), kept only where a land mask says "land". Accurate continents with uniform dot spacing, like the references. Dots twinkle subtly; brighter toward coasts.
3. Ocean dot field — very sparse, dim dots (exploring only grows them).
4. Coastline glow — brighter dots along land edges (computed from the mask once).
5. Lat/long grid — thin lines every 15° (landing) / extra fine lines faded in on explore.
6. Atmosphere — bright cyan rim ring + soft outer halo (reworked existing shader, in #00C8FF / #168BFF).
7. Scan sweep — a horizontal band of light moving pole to pole in the land shader (no extra geometry).
8. Exploration extras (faded in by `detail`): 3–5 tilted orbital trajectory lines with travelling dots, arc "connections" between a few cities with pulses, floating tech particles/small squares around the planet.

The existing satellite ring stays on landing.

## Screens
- Landing: same composition; "GX SPACE" logo; centred clean hologram; ENTER below.
- Exploration: same structure; hologram larger and centred-left on desktop / upper area on mobile (current framing kept); denser layers. HUD stays clear of the planet.
- Rebrand all "GX EARTH" text, page title and meta to GX SPACE. Palette tokens set to #168BFF and #00C8FF.

## Interaction (kept, checked)
Auto-rotation, mouse drag, wheel zoom, touch drag, pinch zoom, ENTER/EXIT camera transitions. Auto-rotation pauses while dragging and resumes after. Reduced-motion: no auto-spin, no sweep/pulses, instant camera cuts.

## Performance budget
| | Desktop | Mobile |
|---|---|---|
| Land dots | ~60k | ~22k |
| Extras particles | ~1.5k | ~400 |
| Pixel ratio | up to 1.75 | up to 1.25 |
| Draw calls | ~12 | ~8 |
- No big textures: the land mask is one small 1024×512 image, read once into a CPU array then dropped; 2048 texture files removed.
- All points in one `Points` buffer per layer with one custom shader; animation in the GPU via a time uniform — no per-dot JS each frame, no React state per frame.
- Glow is done in shaders with additive blending, no bloom post-processing (the biggest cost on weak GPUs).
- PerformanceMonitor steps down pixel ratio, then hides extras if frame rate drops.
- Geometry/materials created in `useMemo` and disposed on unmount; Environment/realistic lights removed.

## Known limitations
- The sandbox has no GPU: I can verify via screenshots, not frame rate or touch feel.
- Dots look like the references at normal size; extreme zoom-in shows individual dots (by design).
- Reference images used as look targets only, not displayed.
- Land mask source: a public-domain equirectangular land map (Natural Earth-derived), stored locally.

## Technical details
Files new: `src/components/earth/HoloEarth.tsx`, `holo/LandPoints.tsx`, `holo/GridLines.tsx`, `holo/OrbitalTrails.tsx`, `holo/Connections.tsx`, `holo/FloatingParticles.tsx`, `holo/shaders.ts`, `src/lib/land-sampling.ts` (pure TS: Fibonacci points + mask lookup, unit-tested), `public/textures/land_mask_1024.png`.
Files changed: `EarthScene.tsx` (swap Earth→HoloEarth, drop Environment/lights, pass mode), `Atmosphere.tsx` (colours, intensity uniform), `CameraRig.tsx` (expose transition progress via ref, reduced motion), `useQualityTier.ts` (dot counts, dpr, reduced motion), `earth-config.ts` (new constants), `Logo.tsx`, `LandingOverlay.tsx`, `ExplorationOverlay.tsx`, `__root.tsx`, `index.tsx` meta, `styles.css` tokens, `AGENTS.md`.
Removed: `Earth.tsx`, old 2048 textures. No new dependencies.
Mask loading: image decoded to a canvas once, sampled for dot generation, then released; `data-scene-ready` fires after the first frame with dots.
Verify: 1440×900 and 390×844 screenshots of both screens, transition both ways, lint and tests.
