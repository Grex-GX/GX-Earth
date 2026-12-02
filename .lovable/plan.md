# GX EARTH — rebuild from screenshots, responsive from the start

Recreate both screens from the screenshots in this empty project, matching the desktop look, and design the mobile layout alongside.

## Screen 1 — Landing (/)
- Full-screen dark space background with faint stars and thin cyan corner brackets.
- Top: GX EARTH logo (eye-orbit icon, "GX" white + "EARTH" cyan), subtitle "PLANETARY EXPLORATION SYSTEM".
- Center: large rotating 3D Earth with blue atmospheric glow and a thin tilted orbit ring with a small moving satellite dot.
- Overlay title: small label "LIVE PLANETARY MODEL", "EXPLORE" (white) / "EARTH" (cyan), tagline "One planet. Infinite perspective."
- Side readouts: LAT 34.0522° N (left), LNG 118.2437° W (right).
- Bottom: bracketed ENTER ↗ button, "● SYSTEM ONLINE" and "01 / 01".
- ENTER triggers a camera zoom into the Earth, then shows the exploration screen.

## Screen 2 — Exploration
- Earth enlarged, filling and bleeding off the frame, slowly rotating.
- Top-left logo, top-right "● GLOBAL FEED ACTIVE".
- Left: "GX / ORBITAL VIEW", big "Planet Earth", "LIVE ATMOSPHERIC VISUALIZATION · 12,742 KM DIAMETER".
- Bottom-right: SURFACE SCAN bar animating to 87.3%.
- Bottom-left: "← EXIT ORBIT" zooms back out to the landing screen.

## Mobile (390 × 844)
- Landing: logo on top, title stacked above a smaller Earth sized to screen width, orbit ring scaled down, LAT/LNG moved into a compact row above the ENTER button, full-width thumb-sized ENTER, status row at the bottom. Respects notch/home-bar safe areas.
- Exploration: Earth framed in the upper half; info in a bottom glass panel (title, details, scan bar); EXIT ORBIT as a clear tappable button; feed status stays top-right.
- Touch: drag to rotate the Earth on both screens; no hover-only controls.
- Lighter rendering on phones (lower pixel ratio, fewer stars).

## Visual identity
Near-black navy background, cyan accent, wide-tracked futuristic display font (Orbitron-style) for headings, small monospace-like caps for HUD labels.

## Technical details
- TanStack Start route `/` with `ssr: false`; three + @react-three/fiber + drei.
- Earth: CC0/NASA-derived day texture, cloud layer, fresnel atmosphere shader; local Lightformer environment, no remote HDR.
- Screen state (landing/exploring) in React; camera transitions animated in a single useFrame.
- Layout via Tailwind breakpoints; camera distance and Earth offset derived from viewport aspect.
- Semantic tokens in src/styles.css; fonts linked in __root head; page title/description set.
- Verify screenshots at 1440×900 and 390×844 for both screens.
