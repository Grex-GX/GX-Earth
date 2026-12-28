import { z } from "zod";

import {
  encodeFlightsPayload,
  normalizeAdsbLolJson,
  normalizeOpenSkyJson,
  sampleFlightsUniformly,
} from "./normalize";
import type { AircraftTelemetry, FlightsApiPayload } from "./types";

const OPENSKY_STATES_URL = "https://opensky-network.org/api/states/all";
const OPENSKY_TOKEN_URL =
  "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token";
const ADSB_LOL_POINT_BASE = "https://api.adsb.lol/v2/point";
const ADSB_LOL_MIL_URL = "https://api.adsb.lol/v2/mil";
const AIRPLANES_LIVE_POINT_BASE = "https://api.airplanes.live/v2/point";
const ADSB_FI_POINT_BASE = "https://opendata.adsb.fi/api/v2/lat";

const REAL_AIRCRAFT_CAP = 1000;
const FRESH_TTL_MS = 15_000;
const FALLBACK_TTL_MS = 25_000;
const REGIONAL_RADIUS_NM = 250;
const UPSTREAM_TIMEOUT_MS = 8500;
const MAX_UPSTREAM_BYTES = 10 * 1024 * 1024;
const DEFAULT_429_COOLDOWN_MS = 120_000;
const MIN_COOLDOWN_MS = 30_000;
const MAX_COOLDOWN_MS = 30 * 60_000;
const FAILURE_COOLDOWN_MS = 20_000;
const USER_AGENT = "GX-EARTH/0.9.5 (+https://earth.gxspace.tech)";

type FallbackHubSpec = {
  provider: "adsb-lol" | "airplanes-live" | "adsb-fi";
  lat: number;
  lng: number;
  url: string;
  isMilitaryFeed: boolean;
};

// 12 major global hubs distributed across 3 keyless readsb/tar1090 APIs (4 per provider)
// so fallback traffic covers every inhabited continent without throttling a single upstream.
const GLOBAL_FALLBACK_HUBS: ReadonlyArray<FallbackHubSpec> = [
  {
    provider: "adsb-lol",
    lat: 51.5,
    lng: -0.1,
    url: `${ADSB_LOL_POINT_BASE}/51.5/-0.1/${String(REGIONAL_RADIUS_NM)}`,
    isMilitaryFeed: false,
  },
  {
    provider: "adsb-lol",
    lat: 40.7,
    lng: -74.0,
    url: `${ADSB_LOL_POINT_BASE}/40.7/-74.0/${String(REGIONAL_RADIUS_NM)}`,
    isMilitaryFeed: false,
  },
  {
    provider: "adsb-lol",
    lat: 25.2,
    lng: 55.3,
    url: `${ADSB_LOL_POINT_BASE}/25.2/55.3/${String(REGIONAL_RADIUS_NM)}`,
    isMilitaryFeed: false,
  },
  {
    provider: "adsb-lol",
    lat: 35.7,
    lng: 139.7,
    url: `${ADSB_LOL_POINT_BASE}/35.7/139.7/${String(REGIONAL_RADIUS_NM)}`,
    isMilitaryFeed: false,
  },
  {
    provider: "airplanes-live",
    lat: 50.0,
    lng: 8.6,
    url: `${AIRPLANES_LIVE_POINT_BASE}/50.0/8.6/${String(REGIONAL_RADIUS_NM)}`,
    isMilitaryFeed: false,
  },
  {
    provider: "airplanes-live",
    lat: 34.0,
    lng: -118.2,
    url: `${AIRPLANES_LIVE_POINT_BASE}/34.0/-118.2/${String(REGIONAL_RADIUS_NM)}`,
    isMilitaryFeed: false,
  },
  {
    provider: "airplanes-live",
    lat: 1.3,
    lng: 103.9,
    url: `${AIRPLANES_LIVE_POINT_BASE}/1.3/103.9/${String(REGIONAL_RADIUS_NM)}`,
    isMilitaryFeed: false,
  },
  {
    provider: "airplanes-live",
    lat: -23.5,
    lng: -46.6,
    url: `${AIRPLANES_LIVE_POINT_BASE}/-23.5/-46.6/${String(REGIONAL_RADIUS_NM)}`,
    isMilitaryFeed: false,
  },
  {
    provider: "adsb-fi",
    lat: 40.5,
    lng: -3.6,
    url: `${ADSB_FI_POINT_BASE}/40.5/lon/-3.6/dist/${String(REGIONAL_RADIUS_NM)}`,
    isMilitaryFeed: false,
  },
  {
    provider: "adsb-fi",
    lat: 41.9,
    lng: -87.9,
    url: `${ADSB_FI_POINT_BASE}/41.9/lon/-87.9/dist/${String(REGIONAL_RADIUS_NM)}`,
    isMilitaryFeed: false,
  },
  {
    provider: "adsb-fi",
    lat: -33.9,
    lng: 151.2,
    url: `${ADSB_FI_POINT_BASE}/-33.9/lon/151.2/dist/${String(REGIONAL_RADIUS_NM)}`,
    isMilitaryFeed: false,
  },
  {
    provider: "adsb-fi",
    lat: -26.1,
    lng: 28.2,
    url: `${ADSB_FI_POINT_BASE}/-26.1/lon/28.2/dist/${String(REGIONAL_RADIUS_NM)}`,
    isMilitaryFeed: false,
  },
];

const oauthTokenSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().finite().optional(),
});

export type FlightsEnvCredentials = {
  openSkyClientId?: string | undefined;
  openSkyClientSecret?: string | undefined;
};

export type FlightsGatewayDeps = {
  fetchImpl?: typeof fetch;
  now?: () => number;
  credentials?: () => FlightsEnvCredentials;
};

type CachedEntry = {
  payload: FlightsApiPayload;
  cachedAtMs: number;
};

type TokenCache = {
  token: string;
  expiresAtMs: number;
};

type GatewayState = {
  globalCache: CachedEntry | null;
  fallbackCache: CachedEntry | null;
  lastGoodCache: CachedEntry | null;
  regionalCache: Map<string, CachedEntry>;
  inFlight: Map<string, Promise<CachedEntry | null>>;
  openSkyCooldownUntilMs: number;
  tokenCache: TokenCache | null;
  tokenInFlight: Promise<string | null> | null;
};

const MAX_REGIONAL_ENTRIES = 16;

function createGatewayState(): GatewayState {
  return {
    globalCache: null,
    fallbackCache: null,
    lastGoodCache: null,
    regionalCache: new Map(),
    inFlight: new Map(),
    openSkyCooldownUntilMs: 0,
    tokenCache: null,
    tokenInFlight: null,
  };
}

const defaultState = createGatewayState();

function readRuntimeCredentials(): FlightsEnvCredentials {
  if (!("process" in globalThis)) {
    return {};
  }
  return {
    openSkyClientId: process.env["OPENSKY_CLIENT_ID"],
    openSkyClientSecret: process.env["OPENSKY_CLIENT_SECRET"],
  };
}

export function parseRetryAfterMs(header: string | null, nowMs: number): number {
  if (header === null) {
    return DEFAULT_429_COOLDOWN_MS;
  }
  const trimmed = header.trim();
  if (trimmed.length === 0) {
    return DEFAULT_429_COOLDOWN_MS;
  }
  if (/^\d+(?:\.\d+)?$/u.test(trimmed)) {
    const ms = Number(trimmed) * 1000;
    return Math.min(MAX_COOLDOWN_MS, Math.max(MIN_COOLDOWN_MS, ms));
  }
  const parsedDate = Date.parse(trimmed);
  if (Number.isFinite(parsedDate)) {
    const delta = parsedDate - nowMs;
    return Math.min(MAX_COOLDOWN_MS, Math.max(MIN_COOLDOWN_MS, delta));
  }
  return DEFAULT_429_COOLDOWN_MS;
}

async function readTextCapped(response: Response, maxBytes: number): Promise<string | null> {
  const lengthHeader = response.headers.get("content-length");
  if (lengthHeader !== null && /^\d+$/u.test(lengthHeader) && Number(lengthHeader) > maxBytes) {
    await response.body?.cancel().catch(() => {});
    return null;
  }
  const text = await response.text();
  if (text.length > maxBytes) {
    return null;
  }
  return text;
}

type SnappedAnchor = {
  lat: number;
  lng: number;
  key: string;
};

type AnchorPoint = {
  lat: number;
  lng: number;
};

function snapAnchor(lat: number, lng: number): SnappedAnchor {
  const snappedLat = Math.max(-88, Math.min(88, Math.round(lat / 2) * 2));
  const snappedLng = Math.max(-180, Math.min(180, Math.round(lng / 2) * 2));
  return {
    lat: snappedLat,
    lng: snappedLng,
    key: `${String(snappedLat)},${String(snappedLng)}`,
  };
}

function parseAnchorFromUrl(url: URL): AnchorPoint {
  const rawLat = url.searchParams.get("lat");
  const rawLng = url.searchParams.get("lng");
  if (rawLat !== null && rawLng !== null) {
    const lat = Number(rawLat);
    const lng = Number(rawLng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat, lng };
    }
  }
  return { lat: 48, lng: 8 };
}

function fetchOpenSkyToken(
  state: GatewayState,
  fetchImpl: typeof fetch,
  nowMs: number,
  creds: FlightsEnvCredentials,
): Promise<string | null> {
  const clientId = creds.openSkyClientId?.trim() ?? "";
  const clientSecret = creds.openSkyClientSecret?.trim() ?? "";
  if (clientId.length === 0 || clientSecret.length === 0) {
    return Promise.resolve(null);
  }
  if (state.tokenCache !== null && state.tokenCache.expiresAtMs > nowMs) {
    return Promise.resolve(state.tokenCache.token);
  }
  if (state.tokenInFlight !== null) {
    return state.tokenInFlight;
  }
  const requestPromise = (async (): Promise<string | null> => {
    try {
      const body = new URLSearchParams({
        grant_type: "client_credentials",
        client_id: clientId,
        client_secret: clientSecret,
      });
      const response = await fetchImpl(OPENSKY_TOKEN_URL, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          "user-agent": USER_AGENT,
        },
        body: body.toString(),
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
      if (!response.ok) {
        return null;
      }
      const rawText = await readTextCapped(response, 64 * 1024);
      if (rawText === null) {
        return null;
      }
      let decoded: ReturnType<typeof JSON.parse>;
      try {
        decoded = JSON.parse(rawText);
      } catch {
        return null;
      }
      const parsed = oauthTokenSchema.safeParse(decoded);
      if (!parsed.success) {
        return null;
      }
      const ttlMs = Math.max(60, (parsed.data.expires_in ?? 1800) - 60) * 1000;
      state.tokenCache = {
        token: parsed.data.access_token,
        expiresAtMs: nowMs + ttlMs,
      };
      return parsed.data.access_token;
    } catch {
      return null;
    } finally {
      state.tokenInFlight = null;
    }
  })();
  state.tokenInFlight = requestPromise;
  return requestPromise;
}

async function fetchOpenSkySnapshot(
  state: GatewayState,
  fetchImpl: typeof fetch,
  nowMs: number,
  creds: FlightsEnvCredentials,
): Promise<{ entry: CachedEntry | null; reason: string | null }> {
  if (nowMs < state.openSkyCooldownUntilMs) {
    return { entry: null, reason: "opensky_cooldown" };
  }
  try {
    const token = await fetchOpenSkyToken(state, fetchImpl, nowMs, creds);
    const headers = new Headers({
      accept: "application/json",
      "user-agent": USER_AGENT,
    });
    if (token !== null) {
      headers.set("authorization", `Bearer ${token}`);
    }
    const response = await fetchImpl(OPENSKY_STATES_URL, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (response.status === 429) {
      const cooldown = parseRetryAfterMs(response.headers.get("retry-after"), nowMs);
      state.openSkyCooldownUntilMs = nowMs + cooldown;
      await response.body?.cancel().catch(() => {});
      return { entry: null, reason: "opensky_rate_limited" };
    }
    if (!response.ok) {
      state.openSkyCooldownUntilMs = nowMs + FAILURE_COOLDOWN_MS;
      await response.body?.cancel().catch(() => {});
      return { entry: null, reason: `opensky_http_${String(response.status)}` };
    }
    const text = await readTextCapped(response, MAX_UPSTREAM_BYTES);
    if (text === null) {
      state.openSkyCooldownUntilMs = nowMs + FAILURE_COOLDOWN_MS;
      return { entry: null, reason: "opensky_body_oversize" };
    }
    const normalized = normalizeOpenSkyJson(text, nowMs, REAL_AIRCRAFT_CAP);
    if (normalized === null) {
      state.openSkyCooldownUntilMs = nowMs + FAILURE_COOLDOWN_MS;
      return { entry: null, reason: "opensky_invalid_payload" };
    }
    const payload = encodeFlightsPayload({
      provider: "opensky",
      coverage: "global",
      freshness: "live",
      observedAtMs: normalized.observedAtMs,
      totalTracked: normalized.totalTracked,
      staleReason: null,
      flights: normalized.flights,
    });
    const entry: CachedEntry = { payload, cachedAtMs: nowMs };
    state.globalCache = entry;
    state.lastGoodCache = entry;
    return { entry, reason: null };
  } catch {
    state.openSkyCooldownUntilMs = nowMs + FAILURE_COOLDOWN_MS;
    return { entry: null, reason: "opensky_network_error" };
  }
}

type AdsbHubResult = {
  observedAtMs: number;
  flights: Array<AircraftTelemetry>;
  isMilitaryFeed: boolean;
};

async function fetchAdsbRaw(
  fetchImpl: typeof fetch,
  nowMs: number,
  url: string,
  isMilitaryFeed: boolean,
): Promise<AdsbHubResult | null> {
  try {
    const response = await fetchImpl(url, {
      method: "GET",
      headers: {
        accept: "application/json",
        "user-agent": USER_AGENT,
      },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return null;
    }
    const text = await readTextCapped(response, MAX_UPSTREAM_BYTES);
    if (text === null) {
      return null;
    }
    const normalized = normalizeAdsbLolJson(text, nowMs, {
      isMilitaryFeed,
      maxFlights: 600,
    });
    if (normalized === null || normalized.flights.length === 0) {
      return null;
    }
    return {
      observedAtMs: normalized.observedAtMs,
      flights: normalized.flights,
      isMilitaryFeed,
    };
  } catch {
    return null;
  }
}

async function fetchMultiProviderFallback(
  fetchImpl: typeof fetch,
  nowMs: number,
  anchor: { lat: number; lng: number },
  fallbackReason: string,
): Promise<CachedEntry | null> {
  const requests: Array<{ url: string; isMilitaryFeed: boolean }> = [];
  let anchorNearHub = false;

  for (let i = 0; i < GLOBAL_FALLBACK_HUBS.length; i += 1) {
    const hub = GLOBAL_FALLBACK_HUBS[i];
    if (hub === undefined) {
      continue;
    }
    if (Math.abs(hub.lat - anchor.lat) < 4 && Math.abs(hub.lng - anchor.lng) < 4) {
      anchorNearHub = true;
    }
    requests.push({ url: hub.url, isMilitaryFeed: hub.isMilitaryFeed });
  }

  if (!anchorNearHub) {
    requests.unshift({
      url: `${ADSB_LOL_POINT_BASE}/${String(anchor.lat)}/${String(anchor.lng)}/${String(REGIONAL_RADIUS_NM)}`,
      isMilitaryFeed: false,
    });
  }
  requests.push({ url: ADSB_LOL_MIL_URL, isMilitaryFeed: true });

  const settled = await Promise.allSettled(
    requests.map((item) => fetchAdsbRaw(fetchImpl, nowMs, item.url, item.isMilitaryFeed)),
  );

  // Deduplicate strictly by icao24, preferring the freshest position timestamp.
  const byIcao = new Map<string, AircraftTelemetry>();
  let latestObserved = nowMs;
  let contributingHubs = 0;
  let milContributed = false;

  for (let i = 0; i < settled.length; i += 1) {
    const outcome = settled[i];
    if (outcome === undefined || outcome.status !== "fulfilled" || outcome.value === null) {
      continue;
    }
    const hubData = outcome.value;
    let addedHere = 0;
    for (let j = 0; j < hubData.flights.length; j += 1) {
      const flight = hubData.flights[j];
      if (flight === undefined) {
        continue;
      }
      const existing = byIcao.get(flight.icao24);
      if (existing !== undefined && existing.positionTimeMs >= flight.positionTimeMs) {
        continue;
      }
      byIcao.set(flight.icao24, flight);
      addedHere += 1;
    }
    if (addedHere > 0) {
      contributingHubs += 1;
      if (hubData.isMilitaryFeed) {
        milContributed = true;
      }
      if (hubData.observedAtMs > latestObserved) {
        latestObserved = hubData.observedAtMs;
      }
    }
  }

  if (byIcao.size === 0) {
    return null;
  }

  const combined = Array.from(byIcao.values());
  const sampled = sampleFlightsUniformly(combined, REAL_AIRCRAFT_CAP);
  const coverage = contributingHubs >= 2 || milContributed ? "global" : "regional";
  const reasonTag =
    contributingHubs >= 2
      ? `${fallbackReason}:multi_hub`
      : milContributed
        ? `${fallbackReason}:military`
        : fallbackReason;

  const payload = encodeFlightsPayload({
    provider: "adsb-lol",
    coverage,
    freshness: "live",
    observedAtMs: latestObserved,
    totalTracked: combined.length,
    staleReason: reasonTag,
    flights: sampled,
  });
  return { payload, cachedAtMs: nowMs };
}

interface EdgeCacheStorage extends CacheStorage {
  readonly default?: Cache;
}

function hasDefaultEdgeCache(storage: CacheStorage): storage is EdgeCacheStorage {
  return "default" in storage;
}

function getEdgeCache(): Cache | null {
  if (!("caches" in globalThis)) {
    return null;
  }
  const cacheStorage = globalThis.caches;
  if (hasDefaultEdgeCache(cacheStorage) && cacheStorage.default !== undefined) {
    return cacheStorage.default;
  }
  return null;
}

function buildJsonResponse(
  payload: FlightsApiPayload,
  cacheHeader: "HIT" | "MISS" | "STALE" | "FALLBACK",
  latencyMs: number,
): Response {
  const isStale = payload.freshness === "stale";
  const headers = new Headers({
    "cache-control": isStale ? "no-store" : "public, max-age=10, s-maxage=15",
    "x-flights-provider": payload.provider,
    "x-flights-coverage": payload.coverage,
    "x-flights-cache": cacheHeader,
    "x-flights-latency-ms": String(Math.max(0, Math.round(latencyMs))),
  });
  if (isStale) {
    headers.set("x-data-stale", "true");
  }
  return Response.json(payload, { status: 200, headers });
}

function storeRegionalCache(state: GatewayState, key: string, entry: CachedEntry): void {
  state.regionalCache.set(key, entry);
  while (state.regionalCache.size > MAX_REGIONAL_ENTRIES) {
    const oldest = state.regionalCache.keys().next().value;
    if (oldest === undefined) {
      break;
    }
    state.regionalCache.delete(oldest);
  }
}

export function createFlightsGateway(
  deps: FlightsGatewayDeps = {},
): (request: Request) => Promise<Response> {
  const state =
    deps.fetchImpl !== undefined || deps.now !== undefined ? createGatewayState() : defaultState;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const now = deps.now ?? ((): number => Date.now());
  const credentials = deps.credentials ?? readRuntimeCredentials;

  return async function handleFlightsRequest(request: Request): Promise<Response> {
    const startedMs = performance.now();
    if (request.method !== "GET") {
      return Response.json(
        { error: "Method not allowed" },
        { status: 405, headers: { allow: "GET", "cache-control": "no-store" } },
      );
    }

    let url: URL;
    try {
      url = new URL(request.url);
    } catch {
      return Response.json(
        { error: "Invalid request URL" },
        { status: 400, headers: { "cache-control": "no-store" } },
      );
    }
    const rawAnchor = parseAnchorFromUrl(url);
    const anchor = snapAnchor(rawAnchor.lat, rawAnchor.lng);
    const nowMs = now();

    if (state.globalCache !== null && nowMs - state.globalCache.cachedAtMs < FRESH_TTL_MS) {
      return buildJsonResponse(state.globalCache.payload, "HIT", performance.now() - startedMs);
    }
    if (
      state.fallbackCache !== null &&
      nowMs < state.openSkyCooldownUntilMs &&
      nowMs - state.fallbackCache.cachedAtMs < FALLBACK_TTL_MS
    ) {
      return buildJsonResponse(state.fallbackCache.payload, "HIT", performance.now() - startedMs);
    }

    const edgeCache = getEdgeCache();
    const edgeCacheKey = new Request(`${url.origin}/api/flights?anchor=${anchor.key}`, {
      method: "GET",
    });
    if (edgeCache !== null) {
      try {
        const edgeHit = await edgeCache.match(edgeCacheKey);
        if (edgeHit !== undefined) {
          return new Response(edgeHit.body, {
            status: edgeHit.status,
            statusText: edgeHit.statusText,
            headers: new Headers(edgeHit.headers),
          });
        }
      } catch {
        // Ignore edge cache errors and proceed to origin fetch.
      }
    }

    const flightKey = nowMs < state.openSkyCooldownUntilMs ? "global-fallback" : anchor.key;
    let refreshPromise = state.inFlight.get(flightKey);
    if (refreshPromise === undefined) {
      refreshPromise = (async (): Promise<CachedEntry | null> => {
        try {
          const openSky = await fetchOpenSkySnapshot(state, fetchImpl, nowMs, credentials());
          if (openSky.entry !== null) {
            return openSky.entry;
          }

          if (state.globalCache !== null) {
            return {
              cachedAtMs: state.globalCache.cachedAtMs,
              payload: {
                ...state.globalCache.payload,
                freshness: "stale",
                staleReason: openSky.reason ?? "opensky_unavailable",
              },
            };
          }

          if (
            state.fallbackCache !== null &&
            nowMs - state.fallbackCache.cachedAtMs < FALLBACK_TTL_MS
          ) {
            return state.fallbackCache;
          }
          const regionalHit = state.regionalCache.get(anchor.key);
          if (regionalHit !== undefined && nowMs - regionalHit.cachedAtMs < FRESH_TTL_MS) {
            return regionalHit;
          }
          const fallback = await fetchMultiProviderFallback(
            fetchImpl,
            nowMs,
            anchor,
            openSky.reason ?? "opensky_unavailable",
          );
          if (fallback !== null) {
            if (fallback.payload.coverage === "global") {
              state.fallbackCache = fallback;
            } else {
              storeRegionalCache(state, anchor.key, fallback);
            }
            state.lastGoodCache = fallback;
            return fallback;
          }
          const staleCandidate = state.fallbackCache ?? regionalHit ?? state.lastGoodCache;
          if (staleCandidate !== null && staleCandidate !== undefined) {
            return {
              cachedAtMs: staleCandidate.cachedAtMs,
              payload: {
                ...staleCandidate.payload,
                freshness: "stale",
                staleReason: openSky.reason ?? "upstream_unavailable",
              },
            };
          }
          return null;
        } catch {
          if (state.lastGoodCache !== null) {
            return {
              cachedAtMs: state.lastGoodCache.cachedAtMs,
              payload: {
                ...state.lastGoodCache.payload,
                freshness: "stale",
                staleReason: "gateway_error_stale",
              },
            };
          }
          return null;
        }
      })().finally(() => {
        state.inFlight.delete(flightKey);
      });
      state.inFlight.set(flightKey, refreshPromise);
    }

    const result = await refreshPromise;
    if (result === null) {
      return Response.json(
        { error: "Live flight feeds are temporarily unavailable" },
        { status: 503, headers: { "cache-control": "no-store", "retry-after": "30" } },
      );
    }

    const cacheTag =
      result.payload.freshness === "stale"
        ? "STALE"
        : result.payload.provider === "adsb-lol"
          ? "FALLBACK"
          : "MISS";
    const response = buildJsonResponse(result.payload, cacheTag, performance.now() - startedMs);

    if (edgeCache !== null && result.payload.freshness === "live") {
      try {
        await edgeCache.put(edgeCacheKey, response.clone());
      } catch {
        // Non-fatal if edge cache refuses entry.
      }
    }
    return response;
  };
}

export const handleFlightsRequest = createFlightsGateway();
