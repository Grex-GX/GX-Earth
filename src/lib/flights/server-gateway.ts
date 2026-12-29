import { z } from "zod";

import {
  decodeFlightsPayload,
  dedupeAndSampleFlights,
  encodeFlightsPayload,
  normalizeAdsbLolJson,
  normalizeOpenSkyJson,
} from "./normalize";
import type { AircraftTelemetry, FlightsApiPayload } from "./types";

const OPENSKY_STATES_URL = "https://opensky-network.org/api/states/all";
const OPENSKY_TOKEN_URL =
  "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token";
const ADSB_LOL_POINT_BASE = "https://api.adsb.lol/v2/point";
const ADSB_LOL_MIL_URL = "https://api.adsb.lol/v2/mil";
const ADSB_FI_POINT_BASE = "https://opendata.adsb.fi/api/v2/lat";
const ADSB_FI_MIL_URL = "https://opendata.adsb.fi/api/v2/mil";

export const DEFAULT_REAL_AIRCRAFT_CAP = 1500;
export const MIN_REAL_AIRCRAFT_CAP = 250;
export const MAX_REAL_AIRCRAFT_CAP = 3000;
const FRESH_TTL_MS = 15_000;
const FALLBACK_TTL_MS = 45_000;
const STALE_SWR_TTL_MS = 180_000;
const ROLLING_POOL_TTL_MS = 360_000;
const REGIONAL_RADIUS_NM = 250;
const OPENSKY_TIMEOUT_MS = 4800;
const ADSB_TIMEOUT_MS = 3800;
const MAX_UPSTREAM_BYTES = 10 * 1024 * 1024;
const DEFAULT_429_COOLDOWN_MS = 120_000;
const ADSB_LOL_429_COOLDOWN_MS = 10 * 60_000;
const MIN_COOLDOWN_MS = 30_000;
const MAX_COOLDOWN_MS = 30 * 60_000;
const FAILURE_COOLDOWN_MS = 45_000;
const USER_AGENT = "GX-EARTH/0.9.12 (+https://earth.gxspace.tech)";

type HubSpec = {
  lat: number;
  lng: number;
  provider: "adsb-lol" | "adsb-fi";
  isMilitaryFeed: boolean;
};

function buildHubUrl(hub: HubSpec): string {
  if (hub.isMilitaryFeed) {
    return hub.provider === "adsb-fi" ? ADSB_FI_MIL_URL : ADSB_LOL_MIL_URL;
  }
  const r = String(REGIONAL_RADIUS_NM);
  if (hub.provider === "adsb-fi") {
    return `${ADSB_FI_POINT_BASE}/${String(hub.lat)}/lon/${String(hub.lng)}/dist/${r}`;
  }
  return `${ADSB_LOL_POINT_BASE}/${String(hub.lat)}/${String(hub.lng)}/${r}`;
}

// 6 global quartets (25 hubs across North America, Europe, N. Atlantic, South America,
// Africa, Middle East, India, East/SE Asia, Oceania, Pacific & Global Military).
// Strictly <= 5 concurrent outbound sockets per wave (max 1 adsb.fi call per wave to respect its 1 req/s rule).
const GLOBAL_HUB_WAVES: ReadonlyArray<ReadonlyArray<HubSpec>> = [
  // Wave 0: W.Europe (London), US Northeast (NYC), East Asia (Tokyo), Middle East (Dubai via adsb.fi)
  [
    { lat: 51.5, lng: -0.1, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: 40.7, lng: -74.0, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: 35.7, lng: 139.7, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: 25.2, lng: 55.3, provider: "adsb-fi", isMilitaryFeed: false },
  ],
  // Wave 1: US West (LAX), South America (Sao Paulo), SE Asia (Singapore), Oceania (Sydney via adsb.fi), Military
  [
    { lat: 34.0, lng: -118.2, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: -23.5, lng: -46.6, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: 1.3, lng: 103.9, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: -33.9, lng: 151.2, provider: "adsb-fi", isMilitaryFeed: false },
    { lat: 0, lng: 0, provider: "adsb-lol", isMilitaryFeed: true },
  ],
  // Wave 2: US Midwest (Chicago), Central Europe (Frankfurt), East China/Korea, North Atlantic (Iceland via adsb.fi)
  [
    { lat: 41.9, lng: -87.9, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: 50.0, lng: 8.6, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: 33.8, lng: 123.8, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: 64.0, lng: -22.6, provider: "adsb-fi", isMilitaryFeed: false },
  ],
  // Wave 3: US South (Dallas/Atlanta), Iberia (Madrid), India (Delhi/Mumbai), N. South America (Bogota via adsb.fi)
  [
    { lat: 33.2, lng: -90.5, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: 40.4, lng: -3.6, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: 23.8, lng: 75.0, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: 4.7, lng: -74.1, provider: "adsb-fi", isMilitaryFeed: false },
  ],
  // Wave 4: Florida/Caribbean (Miami), E.Med/Turkey (Istanbul), HK/Taiwan, Southern Cone (Buenos Aires via adsb.fi)
  [
    { lat: 25.8, lng: -80.3, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: 41.2, lng: 28.8, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: 22.8, lng: 115.5, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: -34.1, lng: -63.5, provider: "adsb-fi", isMilitaryFeed: false },
  ],
  // Wave 5: US Mountain/NW, Mexico/Central America, North Africa (Cairo), Southern Africa (Johannesburg via adsb.fi)
  [
    { lat: 43.0, lng: -113.5, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: 19.4, lng: -99.1, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: 30.1, lng: 31.4, provider: "adsb-lol", isMilitaryFeed: false },
    { lat: -26.1, lng: 28.2, provider: "adsb-fi", isMilitaryFeed: false },
  ],
];

// Single-socket adsb.fi global rotation hubs used when adsb.lol hits its 500/day POP IP quota.
const ADSB_FI_FAILOVER_HUBS: ReadonlyArray<HubSpec> = [
  { lat: 40.7, lng: -74.0, provider: "adsb-fi", isMilitaryFeed: false },
  { lat: 50.5, lng: 4.0, provider: "adsb-fi", isMilitaryFeed: false },
  { lat: 35.7, lng: 139.7, provider: "adsb-fi", isMilitaryFeed: false },
  { lat: 25.2, lng: 55.3, provider: "adsb-fi", isMilitaryFeed: false },
  { lat: 34.0, lng: -118.2, provider: "adsb-fi", isMilitaryFeed: false },
  { lat: -23.5, lng: -46.6, provider: "adsb-fi", isMilitaryFeed: false },
  { lat: 1.3, lng: 103.9, provider: "adsb-fi", isMilitaryFeed: false },
  { lat: -33.9, lng: 151.2, provider: "adsb-fi", isMilitaryFeed: false },
  { lat: -26.1, lng: 28.2, provider: "adsb-fi", isMilitaryFeed: false },
  { lat: 0, lng: 0, provider: "adsb-fi", isMilitaryFeed: true },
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
  stage: "fast" | "full";
};

type TokenCache = {
  token: string;
  expiresAtMs: number;
};

type RollingAircraftEntry = {
  flight: AircraftTelemetry;
  seenAtMs: number;
};

type GatewayState = {
  globalCache: CachedEntry | null;
  fallbackCache: CachedEntry | null;
  lastGoodCache: CachedEntry | null;
  regionalCache: Map<string, CachedEntry>;
  rollingPool: Map<string, RollingAircraftEntry>;
  contributingRegions: Set<string>;
  waveCursor: number;
  fiFailoverCursor: number;
  fiCursorInitialized: boolean;
  inFlight: Map<string, Promise<CachedEntry | null>>;
  openSkyCooldownUntilMs: number;
  adsbLolCooldownUntilMs: number;
  tokenCache: TokenCache | null;
  tokenInFlight: Promise<string | null> | null;
};

const MAX_REGIONAL_ENTRIES = 16;
const MAX_ROLLING_POOL_SIZE = 6500;

function createGatewayState(): GatewayState {
  return {
    globalCache: null,
    fallbackCache: null,
    lastGoodCache: null,
    regionalCache: new Map(),
    rollingPool: new Map(),
    contributingRegions: new Set(),
    waveCursor: 0,
    fiFailoverCursor: 0,
    fiCursorInitialized: false,
    inFlight: new Map(),
    openSkyCooldownUntilMs: 0,
    adsbLolCooldownUntilMs: 0,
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

function parseRequestedLimit(url: URL): number {
  const raw = url.searchParams.get("limit");
  if (raw === null || raw.trim().length === 0) {
    return DEFAULT_REAL_AIRCRAFT_CAP;
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    return DEFAULT_REAL_AIRCRAFT_CAP;
  }
  return Math.max(MIN_REAL_AIRCRAFT_CAP, Math.min(MAX_REAL_AIRCRAFT_CAP, Math.trunc(num)));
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
        signal: AbortSignal.timeout(OPENSKY_TIMEOUT_MS),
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
  aircraftCap: number,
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
      signal: AbortSignal.timeout(OPENSKY_TIMEOUT_MS),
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
    const normalized = normalizeOpenSkyJson(text, nowMs, aircraftCap);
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
      diagnostics: normalized.diagnostics,
    });
    const entry: CachedEntry = { payload, cachedAtMs: nowMs, stage: "full" };
    state.globalCache = entry;
    state.lastGoodCache = entry;
    return { entry, reason: null };
  } catch {
    state.openSkyCooldownUntilMs = nowMs + FAILURE_COOLDOWN_MS;
    return { entry: null, reason: "opensky_network_error" };
  }
}

type AdsbHubResult = {
  hubKey: string;
  provider: "adsb-lol" | "adsb-fi";
  httpStatus: number;
  observedAtMs: number;
  rawCount: number;
  flights: Array<AircraftTelemetry>;
  isMilitaryFeed: boolean;
};

async function fetchAdsbHub(
  fetchImpl: typeof fetch,
  nowMs: number,
  hub: HubSpec,
): Promise<AdsbHubResult | null> {
  const url = buildHubUrl(hub);
  const hubKey = hub.isMilitaryFeed
    ? `${hub.provider}:mil`
    : `${String(hub.lat)},${String(hub.lng)}`;
  try {
    const response = await fetchImpl(url, {
      method: "GET",
      headers: {
        accept: "application/json",
        "user-agent": USER_AGENT,
      },
      signal: AbortSignal.timeout(ADSB_TIMEOUT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return {
        hubKey,
        provider: hub.provider,
        httpStatus: response.status,
        observedAtMs: nowMs,
        rawCount: 0,
        flights: [],
        isMilitaryFeed: hub.isMilitaryFeed,
      };
    }
    const text = await readTextCapped(response, MAX_UPSTREAM_BYTES);
    if (text === null) {
      return null;
    }
    const normalized = normalizeAdsbLolJson(text, nowMs, {
      isMilitaryFeed: hub.isMilitaryFeed,
      skipSampling: true,
    });
    if (normalized === null || normalized.flights.length === 0) {
      return null;
    }
    return {
      hubKey,
      provider: hub.provider,
      httpStatus: 200,
      observedAtMs: normalized.observedAtMs,
      rawCount: normalized.diagnostics.receivedCount,
      flights: normalized.flights,
      isMilitaryFeed: hub.isMilitaryFeed,
    };
  } catch {
    return null;
  }
}

type MergedHubStats = {
  latestObserved: number;
  contributingHubs: number;
  milContributed: boolean;
  rawReceived: number;
  adsbLolRateLimited: boolean;
};

function pruneRollingPool(state: GatewayState, nowMs: number): void {
  for (const [icao, entry] of state.rollingPool.entries()) {
    if (nowMs - entry.seenAtMs > ROLLING_POOL_TTL_MS) {
      state.rollingPool.delete(icao);
    }
  }
  if (state.rollingPool.size === 0) {
    state.contributingRegions.clear();
  }
}

function mergeHubOutcomes(
  state: GatewayState,
  settled: ReadonlyArray<PromiseSettledResult<AdsbHubResult | null>>,
  nowMs: number,
  initialObserved: number,
): MergedHubStats {
  let latestObserved = initialObserved;
  let contributingHubs = 0;
  let milContributed = false;
  let rawReceived = 0;
  let adsbLolRateLimited = false;

  for (let i = 0; i < settled.length; i += 1) {
    const outcome = settled[i];
    if (outcome === undefined || outcome.status !== "fulfilled" || outcome.value === null) {
      continue;
    }
    const hubData = outcome.value;
    if (hubData.provider === "adsb-lol" && hubData.httpStatus === 429) {
      adsbLolRateLimited = true;
      continue;
    }
    if (hubData.flights.length === 0) {
      continue;
    }
    rawReceived += hubData.rawCount;
    let addedHere = 0;
    for (let j = 0; j < hubData.flights.length; j += 1) {
      const flight = hubData.flights[j];
      if (flight === undefined) {
        continue;
      }
      const existing = state.rollingPool.get(flight.icao24);
      if (existing !== undefined && existing.flight.positionTimeMs >= flight.positionTimeMs) {
        continue;
      }
      if (state.rollingPool.size < MAX_ROLLING_POOL_SIZE || existing !== undefined) {
        state.rollingPool.set(flight.icao24, { flight, seenAtMs: nowMs });
        addedHere += 1;
      }
    }
    if (addedHere > 0) {
      contributingHubs += 1;
      state.contributingRegions.add(hubData.hubKey);
      if (hubData.isMilitaryFeed) {
        milContributed = true;
      }
      if (hubData.observedAtMs > latestObserved) {
        latestObserved = hubData.observedAtMs;
      }
    }
  }
  return { latestObserved, contributingHubs, milContributed, rawReceived, adsbLolRateLimited };
}

function buildFallbackEntry(
  state: GatewayState,
  stats: MergedHubStats,
  nowMs: number,
  fallbackReason: string,
  stage: "fast" | "full",
  aircraftCap: number,
): CachedEntry | null {
  if (state.rollingPool.size === 0) {
    return null;
  }
  const combined: Array<AircraftTelemetry> = [];
  for (const item of state.rollingPool.values()) {
    combined.push(item.flight);
  }
  const rawCount = Math.max(combined.length, stats.rawReceived);
  const sampled = dedupeAndSampleFlights(combined, aircraftCap, rawCount);
  const totalRegions = Math.max(stats.contributingHubs, state.contributingRegions.size);
  const coverage = totalRegions >= 2 || stats.milContributed ? "global" : "regional";
  const reasonTag =
    totalRegions >= 2
      ? `${fallbackReason}:multi_hub`
      : stats.milContributed
        ? `${fallbackReason}:military`
        : fallbackReason;

  const payload = encodeFlightsPayload({
    provider: "adsb-lol",
    coverage,
    freshness: "live",
    observedAtMs: stats.latestObserved,
    totalTracked: combined.length,
    staleReason: reasonTag,
    flights: sampled.flights,
    diagnostics: sampled.diagnostics,
  });
  return { payload, cachedAtMs: nowMs, stage };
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
  stage: "fast" | "full",
): Response {
  const isStale = payload.freshness === "stale";
  const headers = new Headers({
    "cache-control": isStale
      ? "no-store"
      : payload.provider === "adsb-lol"
        ? "public, max-age=20, s-maxage=45"
        : "public, max-age=15, s-maxage=30",
    "x-flights-provider": payload.provider,
    "x-flights-coverage": payload.coverage,
    "x-flights-cache": cacheHeader,
    "x-flights-stage": stage,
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

function selectWaveHubs(state: GatewayState, waveIdx: number, nowMs: number): ReadonlyArray<HubSpec> {
  if (nowMs < state.adsbLolCooldownUntilMs) {
    if (!state.fiCursorInitialized) {
      // Seed cold isolates from a time bucket so restarts rotate across all continents
      // instead of permanently locking onto index 0.
      state.fiFailoverCursor = Math.floor(nowMs / 25_000) % ADSB_FI_FAILOVER_HUBS.length;
      state.fiCursorInitialized = true;
    }
    const fiHub = ADSB_FI_FAILOVER_HUBS[state.fiFailoverCursor % ADSB_FI_FAILOVER_HUBS.length];
    state.fiFailoverCursor = (state.fiFailoverCursor + 1) % ADSB_FI_FAILOVER_HUBS.length;
    return fiHub === undefined ? [] : [fiHub];
  }
  return GLOBAL_HUB_WAVES[waveIdx % GLOBAL_HUB_WAVES.length] ?? [];
}

async function hydratePoolFromEdgeBackup(
  state: GatewayState,
  edgeCache: Cache | null,
  backupKey: Request,
  nowMs: number,
): Promise<void> {
  if (edgeCache === null || state.rollingPool.size > 0) {
    return;
  }
  try {
    const backup = await edgeCache.match(backupKey);
    if (backup === undefined) {
      return;
    }
    const decoded = decodeFlightsPayload(await backup.text());
    if (decoded === null || nowMs - decoded.observedAtMs > ROLLING_POOL_TTL_MS) {
      return;
    }
    for (let i = 0; i < decoded.flights.length; i += 1) {
      const f = decoded.flights[i];
      if (f !== undefined) {
        state.rollingPool.set(f.icao24, { flight: f, seenAtMs: decoded.observedAtMs });
      }
    }
    if (decoded.flights.length > 0) {
      state.contributingRegions.add("edge:hydrated");
    }
  } catch {
    // Ignore backup hydration failures.
  }
}

export function createFlightsGateway(
  deps: FlightsGatewayDeps = {},
): (request: Request) => Promise<Response> {
  const isCustomTest = deps.fetchImpl !== undefined || deps.now !== undefined;
  const state = isCustomTest ? createGatewayState() : defaultState;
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
    const requestedStage: "fast" | "full" =
      url.searchParams.get("stage") === "fast" ? "fast" : "full";
    const requestedLimit = parseRequestedLimit(url);
    const nowMs = now();

    // 1. Fresh memory cache hits return immediately (< 5 ms).
    if (state.globalCache !== null && nowMs - state.globalCache.cachedAtMs < FRESH_TTL_MS) {
      return buildJsonResponse(
        state.globalCache.payload,
        "HIT",
        performance.now() - startedMs,
        state.globalCache.stage,
      );
    }
    if (
      state.fallbackCache !== null &&
      nowMs < state.openSkyCooldownUntilMs &&
      nowMs - state.fallbackCache.cachedAtMs < FALLBACK_TTL_MS &&
      (requestedStage === "fast" || state.fallbackCache.stage === "full")
    ) {
      return buildJsonResponse(
        state.fallbackCache.payload,
        "HIT",
        performance.now() - startedMs,
        state.fallbackCache.stage,
      );
    }

    // 2. Canonical global Cloudflare Edge Cache lookup (never fragmented by camera rotation).
    const edgeCache = isCustomTest ? null : getEdgeCache();
    const edgeCacheKey = new Request(
      `${url.origin}/api/flights?stage=${requestedStage}&limit=${String(requestedLimit)}&v=3`,
      { method: "GET" },
    );
    const edgeBackupKey = new Request(`${url.origin}/api/flights?stage=backup&v=3`, {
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
        // Proceed to upstream waves.
      }
    }

    // 3. Stale-while-revalidate: serve recent cached global snapshot while OpenSky cools down.
    if (
      requestedStage === "fast" &&
      state.lastGoodCache !== null &&
      nowMs - state.lastGoodCache.cachedAtMs < STALE_SWR_TTL_MS
    ) {
      return buildJsonResponse(
        {
          ...state.lastGoodCache.payload,
          freshness: "stale",
          staleReason: "swr_fast_cache",
        },
        "STALE",
        performance.now() - startedMs,
        state.lastGoodCache.stage,
      );
    }

    // 4. Single-flight coalescing per stage key.
    const flightKey = `global:${requestedStage}:${String(requestedLimit)}`;
    let refreshPromise = state.inFlight.get(flightKey);
    if (refreshPromise === undefined) {
      refreshPromise = (async (): Promise<CachedEntry | null> => {
        try {
          pruneRollingPool(state, nowMs);
          await hydratePoolFromEdgeBackup(state, edgeCache, edgeBackupKey, nowMs);

          const startWave = state.rollingPool.size === 0 ? 0 : state.waveCursor;
          const wave1Hubs = selectWaveHubs(state, startWave, nowMs);

          // Wave 1 (strictly <= 5 sockets): OpenSky raced in parallel with 4 global hubs.
          const openSkyPromise =
            nowMs < state.openSkyCooldownUntilMs
              ? Promise.resolve<{ entry: CachedEntry | null; reason: string | null }>({
                  entry: null,
                  reason: "opensky_cooldown",
                })
              : fetchOpenSkySnapshot(state, fetchImpl, nowMs, credentials(), requestedLimit);

          const wave1SettledPromise = Promise.allSettled(
            wave1Hubs.map((h) => fetchAdsbHub(fetchImpl, nowMs, h)),
          );

          const [openSky, wave1Settled] = await Promise.all([openSkyPromise, wave1SettledPromise]);
          if (openSky.entry !== null) {
            return openSky.entry;
          }

          if (state.globalCache !== null) {
            return {
              cachedAtMs: state.globalCache.cachedAtMs,
              stage: state.globalCache.stage,
              payload: {
                ...state.globalCache.payload,
                freshness: "stale",
                staleReason: openSky.reason ?? "opensky_unavailable",
              },
            };
          }

          let w1Stats = mergeHubOutcomes(state, wave1Settled, nowMs, nowMs);
          if (w1Stats.adsbLolRateLimited) {
            state.adsbLolCooldownUntilMs = nowMs + ADSB_LOL_429_COOLDOWN_MS;
            // Immediate single-socket adsb.fi failover if adsb.lol returned 429 on this POP.
            if (w1Stats.contributingHubs === 0) {
              const fiRescueHubs = selectWaveHubs(state, startWave, nowMs);
              const rescueSettled = await Promise.allSettled(
                fiRescueHubs.map((h) => fetchAdsbHub(fetchImpl, nowMs, h)),
              );
              const rescueStats = mergeHubOutcomes(state, rescueSettled, nowMs, w1Stats.latestObserved);
              w1Stats = {
                latestObserved: rescueStats.latestObserved,
                contributingHubs: w1Stats.contributingHubs + rescueStats.contributingHubs,
                milContributed: w1Stats.milContributed || rescueStats.milContributed,
                rawReceived: w1Stats.rawReceived + rescueStats.rawReceived,
                adsbLolRateLimited: true,
              };
            }
          }

          // Progressive fast return: deliver Wave 1 immediately without waiting for Wave 2.
          if (requestedStage === "fast" && state.rollingPool.size > 0) {
            state.waveCursor = (startWave + 1) % GLOBAL_HUB_WAVES.length;
            const fastEntry = buildFallbackEntry(
              state,
              w1Stats,
              nowMs,
              openSky.reason ?? "opensky_unavailable",
              "fast",
              requestedLimit,
            );
            if (fastEntry !== null) {
              state.lastGoodCache = fastEntry;
              if (state.fallbackCache === null || state.fallbackCache.stage === "fast") {
                state.fallbackCache = fastEntry;
              }
              return fastEntry;
            }
          }

          // Wave 2 (strictly <= 5 sockets): enrich next global quartet.
          // If in adsb.fi-only failover mode on live runtime, space by 1.15s to respect 1 req/s.
          if (!isCustomTest && nowMs < state.adsbLolCooldownUntilMs) {
            await new Promise<void>((resolve) => {
              setTimeout(resolve, 1050);
            });
          }
          const wave2Idx = (startWave + 1) % GLOBAL_HUB_WAVES.length;
          const wave2Hubs = selectWaveHubs(state, wave2Idx, nowMs);
          const wave2Settled = await Promise.allSettled(
            wave2Hubs.map((h) => fetchAdsbHub(fetchImpl, nowMs, h)),
          );
          const w2Stats = mergeHubOutcomes(state, wave2Settled, nowMs, w1Stats.latestObserved);
          if (w2Stats.adsbLolRateLimited) {
            state.adsbLolCooldownUntilMs = nowMs + ADSB_LOL_429_COOLDOWN_MS;
          }
          state.waveCursor = (startWave + 2) % GLOBAL_HUB_WAVES.length;

          const mergedStats: MergedHubStats = {
            latestObserved: w2Stats.latestObserved,
            contributingHubs: w1Stats.contributingHubs + w2Stats.contributingHubs,
            milContributed: w1Stats.milContributed || w2Stats.milContributed,
            rawReceived: w1Stats.rawReceived + w2Stats.rawReceived,
            adsbLolRateLimited: w1Stats.adsbLolRateLimited || w2Stats.adsbLolRateLimited,
          };

          const fullEntry = buildFallbackEntry(
            state,
            mergedStats,
            nowMs,
            openSky.reason ?? "opensky_unavailable",
            "full",
            requestedLimit,
          );
          if (fullEntry !== null) {
            if (fullEntry.payload.coverage === "global") {
              state.fallbackCache = fullEntry;
            } else {
              storeRegionalCache(state, anchor.key, fullEntry);
            }
            state.lastGoodCache = fullEntry;
            return fullEntry;
          }

          const staleCandidate =
            state.fallbackCache ?? state.regionalCache.get(anchor.key) ?? state.lastGoodCache;
          if (staleCandidate !== null && staleCandidate !== undefined) {
            return {
              cachedAtMs: staleCandidate.cachedAtMs,
              stage: staleCandidate.stage,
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
              stage: state.lastGoodCache.stage,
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
    const response = buildJsonResponse(
      result.payload,
      cacheTag,
      performance.now() - startedMs,
      result.stage,
    );

    if (edgeCache !== null && result.payload.freshness === "live") {
      try {
        await edgeCache.put(edgeCacheKey, response.clone());
        const backupResponse = Response.json(result.payload, {
          status: 200,
          headers: { "cache-control": "public, max-age=240, s-maxage=240" },
        });
        await edgeCache.put(edgeBackupKey, backupResponse);
      } catch {
        // Non-fatal if edge cache refuses entry.
      }
    }
    return response;
  };
}

export const handleFlightsRequest = createFlightsGateway();
