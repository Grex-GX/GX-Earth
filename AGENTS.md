<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Linting

The `lint` script runs ESLint, then Oxlint with the strict rule set in
`tools/oxlint/strict.ts`, which `oxlint.config.ts` loads. Run it after
changing code and fix each finding in the code: do not disable a rule, add an
ignore, or add a cast to make it pass. The set is stricter than a usual React
setup: no `as` casts, `any` or `console`; named imports, not `import * as`;
return types on exports; braces on every `if`; explicit conditions
(`value !== null`, not `value`). Some rules read types, so fix type errors
first. `oxlint.config.ts` turns off the rules the starter files and
`src/components/ui/` break as shipped: add nothing to those lists. Oxlint
skips the files Lovable Cloud and Lovable Auth generate under
`src/integrations/`. Both tools skip the Lovable Emails files
(`src/routes/lovable/email/`, `src/routes/email/unsubscribe.ts`,
`src/lib/email-templates/`), companion apps (`expo/`, `mobile/`, `desktop/`),
`.lovable/` and agent tooling folders. The script reports ESLint errors only;
formatting is a warning, which `bunx eslint .` shows and `bunx eslint --fix .`
applies. Oxlint runs only after ESLint passes. When Lovable reports a `lint`
build error, that is this script failing after your last edit. The rules
belong to this project, so change one only when the user asks for a different
standard. Only Oxlint loads `tools/oxlint/`, `@cloudflare/oxlint-config`,
`@oxlint/plugins` and `oxlint-tsgolint`, so keep them even when a tool reports
them unused.

## GX SPACE architecture

- One shared 3D scene (`src/components/earth/EarthScene`) under both screens; screens are HUD overlays in `src/components/hud/`. Why: no duplicate renderers, mode switch only re-frames the camera.
- `src/routes/index.tsx` uses `ssr: false` and holds the `landing | exploring` mode. Why: WebGL is browser-only.
- Feel/framing numbers and demo readouts live in `src/lib/earth-config.ts`. Why: one place to tune.
- `CameraRig` is the single per-frame stepper for camera distance and screen shift (setViewOffset). Why: avoids competing useFrame writers.
- The Earth is one shared layered hologram (`HoloEarth` + `holo/`): `GeographicSurface` retains the 2K RGBA Natural Earth atlas and explicit dim rear/front transparent passes; `GeographicContours` loads separate desktop/mobile packed 1:10m vector coastline and national-boundary geometry decoded by `geographic-lines.ts`; `CityLights` renders all populated places as one population-weighted Points draw call decoded by `city-lights.ts`, with no bloom. Why: zoom-sharp geography and distinct cities without enlarging textures or burdening phones with desktop downloads.
- Holo materials share one uniform set (uTime, uDetail, uScale, uScanY) written only in HoloEarth's useFrame; `uDetail` 0→1 blends landing→exploring. Why: one planet, one stepper, no per-frame React state.
- Point-sampling math lives in `src/lib/land-sampling.ts` (pure TS, unit-tested). Why: testable without WebGL.
- Quality tiers (dot counts, dpr, reduced motion) live in `useQualityTier`; PerformanceMonitor steps down dpr, then exploration extras. Why: ordinary laptops and phones first.
- `[data-scene-ready]` on `<main>` marks the first textured frame. Why: screenshot checks wait on it.
- `CameraRig` writes the shared interaction ref on OrbitControls start/end; the pure `automaticRotationDelta` pauses the globe while interacting or under reduced motion. Why: manual movement must not compete with automatic spin.
- Dev-only `window.earthDebug.snapshot()` reads yaw, detail, interaction state, camera position/distance, draw calls and triangles. Why: verify interaction and effect transitions without waiting for software WebGL to run at real speed.
- Satellites use three compact generated monitoring modules animated in the vertex shader, one per elliptical orbit. Why: discreet geometry without CPU per-object animation or extra models.
- City lights expand each populated place into a deterministic population-weighted metro cluster plus lit corridors between nearby large cities at load (`src/lib/city-clusters.ts`, unit-tested), lighter density on mobile, still one Points draw call. Why: dense urban regions without a larger download.
- Dev-only `window.earthDebug.face(lngDeg, latDeg)` turns a region to face the camera. Why: repeatable regional screenshots.
- Metropolitan glow aggregates the existing expanded urban footprint into population-weighted surface cells and renders cyan fields plus blue falloff in one additional Points pass; keep original city points intact. Why: smooth geographically anchored illumination without independent objects or postprocessing bloom.
- Hand tracking: pure gesture logic in `src/lib/gestures/` (unit-tested with synthetic landmarks); `useHandTracker` owns webcam + MediaPipe and writes a mutable `GestureInput` that only `CameraRig` reads per frame. Its WASM CDN version must equal the pinned package. Why: tracking stays independent of rendering; JS/WASM must match.
- Gestures move the same camera as OrbitControls, clamped to its zoom limits; physical mouse/touch input wins and pauses gestures for `physicalResumeMs`. Why: one camera state, no conflicting inputs, easy switching.
- Gesture classes: zoom-in needs four extended fingers; zoom-out needs none extended plus fingertips near the palm (fist/C-shape, `fingertipPalmDistance`); pinch needs ≥2 of middle/ring/pinky extended on raw and filtered landmarks. Why: a fist must never read as a pinch, ambiguous poses do nothing.
