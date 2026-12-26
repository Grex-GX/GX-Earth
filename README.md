# GX Earth

**GX Earth** is an interactive 3D holographic Earth experience built with React, Three.js, and MediaPipe. It combines packed vector geography, population-weighted urban lighting, orbital monitoring modules, layered deep-space visuals, and optional local hand-gesture control in an installable web application.

## Preview

### Primary
![GX EARTH Primary](<captura de pantallas/desktop.png>)

### Secondary
![GX EARTH Secondary](<captura de pantallas/mobile.png>)

### Hand Tracking
![GX EARTH Hand Tracking](<captura de pantallas/hand-tracking.png>)

**Live demo:** [https://earth.gxspace.tech](https://earth.gxspace.tech)

---

## Features

- **Interactive 3D holographic Earth** — Layered WebGL globe rendered with a 2K Natural Earth atlas, packed 1:10m coastlines and country boundaries (separate desktop and mobile datasets), translucent atmospheric halos, graticule grid, and scanning shell.
- **Global city lights & connection arcs** — Renders 7,342 populated places from Natural Earth as population-weighted GPU point clusters with metropolitan glow fields and animated great-circle connection arcs *(decorative visualizations, not live network traffic)*.
- **Satellite systems & orbital animations** — Three tilted elliptical orbits with compact GPU-animated 3D sensor modules, plus an outer orbital ring on the landing screen.
- **Layered deep-space environment** — Procedural galactic nebula dome and multi-layer starfield with subtle drift and mobile-tuned shader complexity.
- **Real-time hand tracking & gesture control** — Opt-in local webcam processing via MediaPipe Tasks Vision (`@mediapipe/tasks-vision`) supporting up to two hands simultaneously. The raw camera feed is never displayed; only a cyan 21-landmark digital skeleton is rendered inside the gesture panel.
  - Gestures: **pinch & move** (2D rotation), **swipe** (inertial rotation), **open hand** (zoom in), **C-shape** (zoom out), and **double pinch** (selection trigger). A closed fist stays neutral.
  - Includes One-Euro smoothing, calibration, portrait aspect-ratio normalization, progressive camera constraints, GPU-to-CPU delegate fallback, and automatic camera release on stop/unmount.
- **Manual controls** — Drag to rotate and scroll or pinch-zoom with `OrbitControls`. Physical mouse or touch input automatically pauses gesture movement briefly so controls do not compete.
- **Responsive desktop & mobile experience** — Dedicated layouts for desktop, mobile portrait, and mobile landscape with safe-area inset handling, live shader uniform synchronization across orientation changes, adaptive quality tiers, and `prefers-reduced-motion` support.
- **Progressive Web App (PWA)** — Standalone web app manifest, custom icons, and Service Worker (`public/sw.js`) caching the application shell, static geographic assets, and MediaPipe runtime/model after first camera activation. Displays an `Offline · cached` status indicator when disconnected.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Core** | React 19, TypeScript 5.8, Vite 8 |
| **Framework & Routing** | TanStack Start, TanStack Router, TanStack Query |
| **3D & Graphics** | Three.js (`0.187`), React Three Fiber (`^9`), Drei (`^10`), custom GLSL shaders |
| **Hand Tracking** | `@mediapipe/tasks-vision` (`1.2.3`) |
| **Styling & UI** | Tailwind CSS v4, Radix UI primitives, Lucide React |
| **Deployment** | Nitro (`cloudflare-module`), Cloudflare Workers (`wrangler.jsonc`) |
| **Quality & Testing** | Vitest 4, Testing Library, ESLint 9, Oxlint, Prettier |

---

## Local Development

### Prerequisites

- **Node.js** 20+ (with `npm`) or **Bun** (a `bun.lock` lockfile is included)
- A WebGL-capable browser
- For testing hand tracking locally: a webcam (browsers allow camera access on `http://localhost` and `https://`)

### Setup

```bash
git clone https://github.com/grex-gx/GX-Earth.git
cd GX-Earth
npm install
npm run dev
```

*(If you use Bun, run `bun install` and `bun run dev`.)*

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Build client, SSR, and Nitro Cloudflare Worker output (`.output/`) |
| `npm run build:dev` | Build in development mode |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run the Vitest unit test suite once |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run lint` | Run ESLint and Oxlint checks |
| `npm run format` | Format files with Prettier |

---

## Project Structure

```text
GX-Earth/
├── public/
│   ├── earth/                  # Natural Earth atlas, desktop/mobile borders, cities binary
│   ├── icons/                  # PWA icons (192, 512, maskable, apple-touch-icon)
│   ├── textures/               # Land mask texture for point sampling
│   ├── _headers                # Security & Permissions-Policy headers (camera=(self))
│   ├── manifest.webmanifest    # Standalone PWA manifest
│   └── sw.js                   # Service Worker for offline shell & asset caching
├── src/
│   ├── assets/                 # Data attribution (CREDITS.md) and asset metadata
│   ├── components/
│   │   ├── earth/              # EarthScene, HoloEarth, CameraRig, Atmosphere, OrbitRing
│   │   │   ├── holo/           # Surface, contours, city lights, glow, arcs, orbits, shaders
│   │   │   └── space/          # SpaceEnvironment & procedural galactic sky shaders
│   │   ├── gesture/            # GesturePanel & useHandTracker (MediaPipe + camera lifecycle)
│   │   ├── hud/                # LandingOverlay, ExplorationOverlay, Logo, EnterButton, StatusDot
│   │   └── ui/                 # Shared UI primitives
│   ├── lib/
│   │   ├── gestures/           # Pure TS dual-hand tracker, gesture machine, smoothing, skeleton
│   │   └── ...                 # Config, city clusters/routes, binary decoders, land sampling, PWA
│   ├── routes/                 # TanStack Start file-based routes (__root.tsx, index.tsx)
│   ├── test/                   # Vitest unit tests (geometry, viewport, PWA, gestures)
│   └── styles.css              # Tailwind v4 theme tokens, HUD glass styles, responsive variants
├── DEPLOYMENT.md               # Cloudflare Workers & PWA installation guide
├── wrangler.jsonc              # Cloudflare Worker configuration (gx-earth)
└── package.json
```

---

## Deployment

Production is hosted independently on **Cloudflare Workers** at [https://earth.gxspace.tech](https://earth.gxspace.tech) using the Nitro `cloudflare-module` preset and `wrangler.jsonc`. See [DEPLOYMENT.md](DEPLOYMENT.md) for deployment and PWA installation steps.

---

## Browser & Device Compatibility

- **3D Rendering:** Modern browsers with WebGL support (Chrome, Edge, Firefox, Safari on desktop; Chrome on Android; Safari on iOS). Performance scales automatically by device tier and monitor frame rate.
- **Hand Tracking:** Requires explicit camera permission, a webcam, and a secure context (**HTTPS** or `localhost`). On first activation, the MediaPipe WASM runtime (`cdn.jsdelivr.net`) and `hand_landmarker.task` model (`storage.googleapis.com`) are downloaded and cached by the Service Worker for subsequent sessions.
- **PWA Installation:** Supported in Chromium-based desktop browsers (Chrome, Edge) and Android Chrome via the manifest and in-app install control.
- **Note:** Automated checks cover unit logic and desktop/mobile-viewport rendering; camera initialization, gesture ergonomics, and home-screen installation vary across physical mobile hardware and should be verified directly on target devices.

---

## Credits & Third-Party Libraries

- **Geographic datasets:** [Natural Earth](https://github.com/nvkelso/natural-earth-vector) (public domain) — 1:50m country polygons, 1:10m coastlines and admin-0 land boundaries, and 1:10m populated places. See [src/assets/CREDITS.md](src/assets/CREDITS.md) for encoding details.
- **3D rendering:** [Three.js](https://threejs.org/), [React Three Fiber](https://r3f.docs.pmnd.rs/), [Drei](https://drei.docs.pmnd.rs/)
- **Hand tracking:** [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker)
- **Web framework & styling:** [TanStack Start](https://tanstack.com/start), [Tailwind CSS](https://tailwindcss.com/), [Radix UI](https://www.radix-ui.com/), [Lucide Icons](https://lucide.dev/)
- **Fonts:** Orbitron, Exo 2, and JetBrains Mono via Google Fonts
