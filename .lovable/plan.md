# GX SPACE — Iteration 1: High-Fidelity Holographic Earth Surface

Target: the attached Africa/Europe reference. Surface only — no HUD, navigation, transitions, lighting or network changes.

## What changes visually
1. **Continents**: dark translucent steel-blue fill (not bright cyan), with a faint inner sheen so land reads as a solid holographic plate against the near-black ocean.
2. **Coastlines**: brightest element — crisp continuous cyan lines with a soft glow, keeping all small islands from the existing detailed coastline data.
3. **Country borders**: clearly visible but thinner/dimmer than coasts, same cyan family (today they are almost invisible blue).
4. **Ocean**: near-black with a deep-navy undertone, moderate transparency; rear continents remain visible but darker.
5. **Grid**: main meridians/parallels become fine cyan-white and clearly visible; secondary subdivisions stay thinner and fainter.
6. **Remove dotted look**: the cyan land dots that make coasts look pixelated are reduced to a very faint texture (or removed on the surface), since the vector lines now carry the geography.

## Verification
Landing and exploration at 1440×900 and 390×844; close zoom on Europe, Africa and Asia; rear-side view; drag, wheel, pinch, auto-rotate pause; lint, tests and build log. Report only changes that are clearly visible in before/after captures.

## Technical details
- `holo/shaders.ts` `geographicFragment`: land colour → darker blue-grey (`mix(uBlue, navy)`), land alpha up slightly, ocean base `~0.035`, rear factor kept lower than front; drop grain/scan noise intensity.
- `geographicLineFragment`: coast alpha ↑ (~0.7 front), border alpha ↑ to ~0.22–0.3, rear attenuation stays.
- `GeographicContours.tsx`: borders use `HOLO_CYAN` at lower intensity; add a second, slightly larger-radius (1.0015) coastline pass at low alpha for soft glow (one extra draw call, desktop only).
- `GridLines.tsx`: main grid colour → new `HOLO_GRID` (cyan-white) in `earth-config.ts`, base ≈0.26; secondary base ≈0.05.
- `HoloEarth.tsx`: `DotLayer` intensity 0.14 → ~0.04 (keeps layer, removes pixelation).
- No new assets, datasets or dependencies; quality tiers unchanged.

## Limitations
Border/coast resolution is capped by the existing 1:10m data; WebGL line width is 1px, so "thickness" hierarchy is expressed through brightness and the glow pass. Physical-device GPU performance stays unverified (SwiftShader only).
