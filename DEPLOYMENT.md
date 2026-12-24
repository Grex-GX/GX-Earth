# GX SPACE — Independent Deployment & PWA Guide

GX SPACE is built with **React + Three.js + TanStack Start + Nitro (`cloudflare-module`)** and has zero runtime dependency on Antigravity, Lovable, Codex, or any local development server.

All geographic datasets are served locally from `public/earth/` and `public/textures/`:

- `public/earth/earth-geography.png`
- `public/earth/earth-boundaries-desktop.bin`
- `public/earth/earth-boundaries-mobile.bin`
- `public/earth/earth-cities.bin`
- `public/textures/land_mask_1024.png`

---

## 1. Recommended Hosting: Cloudflare Workers (with Static Assets)

Why Cloudflare Workers is the best fit:

- Matches the existing Nitro `cloudflare-module` build target directly (`.output/server/index.mjs` + `.output/public/`).
- Provides automatic **HTTPS** (mandatory for webcam `getUserMedia` and Service Worker registration).
- Serves static assets globally at the edge using `public/_headers`.
- Supports future server-side API routes (e.g., real-time aircraft/satellite feeds) without changing hosts.

---

## 2. Option A — Automatic Deploys via Cloudflare Dashboard + GitHub (Recommended)

1. Push your latest `main` branch to GitHub (via GitHub Desktop or `git push`).
2. Sign in to the Cloudflare Dashboard → **Workers & Pages** → **Create** → **Import a repository**.
3. Select `geanchen07-creator/gx-earth-mobile` and branch `main`.
4. Configure build settings:
   - **Build command:** `npm run build` (or `bun run build`)
   - **Deploy command:** `npx wrangler deploy`
5. Click **Save and Deploy**. Cloudflare automatically builds using the root `wrangler.jsonc` (Worker name `gx-space`, `compatibility_date`, `nodejs_compat`, and observability), which Nitro merges into `.output/server/wrangler.json`, enables HTTPS, and assigns a `*.workers.dev` URL.
6. *(Optional)* Attach a custom domain under **Settings → Domains & Routes**.

---

## 3. Option B — Manual CLI Deployment with Wrangler

Required credentials (never commit these to Git or expose them with a `VITE_` prefix):

- `CLOUDFLARE_API_TOKEN` (Worker Scripts: Edit)
- `CLOUDFLARE_ACCOUNT_ID`

Steps:

```bash
npm run build
npx wrangler deploy
```

Nitro reads the root `wrangler.jsonc`, merges it with the generated `main` and `assets` fields into `.output/server/wrangler.json`, and links it via `.wrangler/deploy/config.json`, so `npx wrangler deploy` deploys both the Worker entry and `.output/public/` static assets automatically.

---

## 4. Installing GX SPACE as a Standalone App (PWA)

### Windows (Google Chrome / Microsoft Edge)

1. Open the public HTTPS URL of GX SPACE.
2. Click the **Install app** pill in the landing screen (or the install icon in the browser address bar → **Install GX SPACE**).
3. Launch **GX SPACE** from the Start Menu, Desktop shortcut, or Taskbar in standalone window mode.

### Android (Google Chrome)

1. Open the public HTTPS URL of GX SPACE in Chrome.
2. Tap **Install app** on the landing screen (or menu `⋮` → **Add to Home screen / Install app**).
3. Open **GX SPACE** from the home screen or app drawer. It launches in standalone mode with full portrait and landscape support and safe-area insets.

---

## 5. Offline Caching & Camera Requirements

- **Offline-ready:** Once opened online at least once, the Service Worker (`public/sw.js`) caches the app shell, icons, manifest, land mask, Earth geography texture, cities dataset, and on-demand boundary datasets. The HUD accurately shows **Offline · cached** when disconnected.
- **Dynamic data safety:** Unmatched network requests (including future real-time aircraft/satellite APIs) are **Network-Only** and never cached indefinitely.
- **Camera & MediaPipe hand tracking:**
  - Requires **HTTPS** (browsers block camera access on plain `http://` except `localhost`).
  - Camera processing stays strictly local on the user's device and stops automatically on `Stop tracking`, unmount, or `pagehide`.
  - MediaPipe WASM and `hand_landmarker.task` (~22 MB) are fetched on first camera activation and cached by the Service Worker in `gx-space-mediapipe-v1` thereafter. If a user tries to start hand tracking offline before that first download completes, GX SPACE displays a clear message instead of failing silently.
