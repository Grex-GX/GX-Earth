/* GX EARTH Service Worker — offline shell, static Earth assets, and opt-in MediaPipe caching. */
const SHELL_CACHE = "gx-earth-shell-v8";
const EARTH_CACHE = "gx-earth-earth-v1";
const ASSET_CACHE = "gx-earth-assets-v6";
const MEDIAPIPE_CACHE = "gx-earth-mediapipe-v1";
const FONT_CACHE = "gx-earth-fonts-v1";

const ACTIVE_CACHES = new Set([
  SHELL_CACHE,
  EARTH_CACHE,
  ASSET_CACHE,
  MEDIAPIPE_CACHE,
  FONT_CACHE,
]);

// Core shell + compact geographic assets. Device-specific boundary datasets
// (desktop 2.8 MB / mobile 1.2 MB) are cached on demand to save mobile data.
const PRECACHE_URLS = [
  "/",
  "/manifest.webmanifest",
  "/favicon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/textures/land_mask_1024.png",
  "/earth/earth-geography.png",
  "/earth/earth-cities.bin",
];

const DEV_PATH_PREFIXES = ["/@vite/", "/@fs/", "/@react-refresh", "/node_modules/"];
const MEDIAPIPE_WASM_PREFIX = "/npm/@mediapipe/tasks-vision@1.2.3/wasm/";
const MEDIAPIPE_MODEL_PREFIX = "/mediapipe-models/hand_landmarker/";

function buildOfflineHtml() {
  return `<!doctype html>
<html lang="en" class="dark">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#010308" />
    <title>GX EARTH — Offline</title>
    <style>
      html, body {
        margin: 0;
        height: 100%;
        background: #010308;
        color: #f2f7ff;
        font-family: system-ui, -apple-system, sans-serif;
        display: flex;
        align-items: center;
        justify-content: center;
        text-align: center;
      }
      .card {
        max-width: 24rem;
        padding: 2rem;
        border-radius: 1.25rem;
        border: 1px solid rgba(0, 200, 255, 0.25);
        background: rgba(6, 14, 30, 0.86);
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.65);
      }
      .title {
        letter-spacing: 0.24em;
        font-size: 1.1rem;
        margin: 0 0 0.75rem;
      }
      .accent {
        color: #00c8ff;
      }
      p {
        color: rgba(210, 226, 245, 0.78);
        font-size: 0.9rem;
        line-height: 1.5;
        margin: 0 0 1.5rem;
      }
      button {
        border: 1px solid rgba(0, 200, 255, 0.55);
        background: rgba(0, 200, 255, 0.14);
        color: #f2f7ff;
        border-radius: 9999px;
        padding: 0.65rem 1.4rem;
        font-size: 0.78rem;
        letter-spacing: 0.18em;
        text-transform: uppercase;
        cursor: pointer;
      }
    </style>
  </head>
  <body>
    <main class="card">
      <h1 class="title">GX <span class="accent">EARTH</span></h1>
      <p>You are offline and the application shell has not been cached yet. Reconnect to load GX EARTH.</p>
      <button type="button" onclick="window.location.reload()">Retry</button>
    </main>
  </body>
</html>`;
}

function isMediaPipeResource(url) {
  if (url.hostname === "cdn.jsdelivr.net" && url.pathname.startsWith(MEDIAPIPE_WASM_PREFIX)) {
    return true;
  }
  if (url.hostname === "storage.googleapis.com" && url.pathname.startsWith(MEDIAPIPE_MODEL_PREFIX)) {
    return true;
  }
  return false;
}

function isDevPath(pathname) {
  for (const prefix of DEV_PATH_PREFIXES) {
    if (pathname.startsWith(prefix)) {
      return true;
    }
  }
  return false;
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached !== undefined) {
    return cached;
  }
  const response = await fetch(request);
  if (response.ok) {
    const contentType = response.headers.get("content-type") ?? "";
    if (cacheName === ASSET_CACHE && contentType.includes("text/html")) {
      return Response.error();
    }
    await cache.put(request, response.clone());
  }
  return response;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const networkPromise = fetch(request)
    .then(async (response) => {
      if (response.ok) {
        await cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => undefined);

  if (cached !== undefined) {
    return cached;
  }
  const networkResponse = await networkPromise;
  if (networkResponse !== undefined) {
    return networkResponse;
  }
  return Response.error();
}

async function networkFirstNavigation(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    const contentType = response.headers.get("content-type") ?? "";
    if (response.ok && contentType.includes("text/html")) {
      await cache.put("/", response.clone());
    }
    return response;
  } catch {
    const cached = await cache.match("/");
    if (cached !== undefined) {
      return cached;
    }
    return new Response(buildOfflineHtml(), {
      status: 503,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (shellCache) => {
      const earthCache = await caches.open(EARTH_CACHE);
      const assetCache = await caches.open(ASSET_CACHE);
      await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          const response = await fetch(url, { cache: "reload" });
          if (!response.ok) {
            return;
          }
          if (url.startsWith("/earth/") || url.startsWith("/textures/")) {
            await earthCache.put(url, response);
          } else if (url.startsWith("/icons/") || url === "/favicon.svg") {
            await assetCache.put(url, response);
          } else {
            await shellCache.put(url, response);
          }
        }),
      );
      await self.skipWaiting();
    }),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (!ACTIVE_CACHES.has(key)) {
              return caches.delete(key);
            }
            return Promise.resolve(false);
          }),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }
  const url = new URL(request.url);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return;
  }

  const sameOrigin = url.origin === self.location.origin;

  if (sameOrigin && isDevPath(url.pathname)) {
    return;
  }

  if (sameOrigin && url.pathname === "/sw.js") {
    return;
  }

  if (sameOrigin && url.pathname.startsWith("/api/")) {
    return;
  }

  if (request.mode === "navigate" && sameOrigin) {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (sameOrigin && url.pathname === "/manifest.webmanifest") {
    event.respondWith(staleWhileRevalidate(request, SHELL_CACHE));
    return;
  }

  if (sameOrigin && (url.pathname.startsWith("/earth/") || url.pathname.startsWith("/textures/"))) {
    event.respondWith(cacheFirst(request, EARTH_CACHE));
    return;
  }

  if (
    sameOrigin &&
    (url.pathname.startsWith("/assets/") ||
      url.pathname.startsWith("/icons/") ||
      url.pathname === "/favicon.svg")
  ) {
    event.respondWith(cacheFirst(request, ASSET_CACHE));
    return;
  }

  if (isMediaPipeResource(url)) {
    event.respondWith(cacheFirst(request, MEDIAPIPE_CACHE));
    return;
  }

  if (url.hostname === "fonts.googleapis.com") {
    event.respondWith(staleWhileRevalidate(request, FONT_CACHE));
    return;
  }

  if (url.hostname === "fonts.gstatic.com") {
    event.respondWith(cacheFirst(request, FONT_CACHE));
    return;
  }
});
