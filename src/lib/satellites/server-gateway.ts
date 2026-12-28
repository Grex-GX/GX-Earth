import { z } from "zod";

import { classifyOrbitRegime } from "./orbital-math";
import {
  indexToSatClass,
  satClassToIndex,
  satellitesApiPayloadSchema,
} from "./types";
import type {
  SatelliteClass,
  SatelliteElement,
  SatellitesApiPayload,
  SatellitesSnapshot,
  SatelliteWireTuple,
} from "./types";

const CELESTRAK_BASE = "https://celestrak.org/NORAD/elements/gp.php";
const CACHE_TTL_MS = 6 * 3_600_000;
const COOLDOWN_MS = 10 * 60_000;
const UPSTREAM_TIMEOUT_MS = 9500;
const MAX_SATELLITES = 480;
const USER_AGENT = "GX-EARTH/0.9.6 (+https://earth.gxspace.tech)";

const ommRecordSchema = z.object({
  OBJECT_NAME: z.string().min(1),
  NORAD_CAT_ID: z.union([z.number().int(), z.string().min(1)]),
  EPOCH: z.string().min(8),
  MEAN_MOTION: z.number().positive(),
  ECCENTRICITY: z.number().min(0).max(0.95),
  INCLINATION: z.number().min(0).max(180),
  RA_OF_ASC_NODE: z.number().min(0).max(360),
  ARG_OF_PERICENTER: z.number().min(0).max(360),
  MEAN_ANOMALY: z.number().min(0).max(360),
});

const ommArraySchema = z.array(ommRecordSchema);

type GroupSpec = {
  group: string;
  satClass: SatelliteClass;
  limit: number;
};

const GROUPS: ReadonlyArray<GroupSpec> = [
  { group: "stations", satClass: "station", limit: 30 },
  { group: "gps-ops", satClass: "navigation", limit: 32 },
  { group: "galileo", satClass: "navigation", limit: 30 },
  { group: "glonass-ops", satClass: "navigation", limit: 28 },
  { group: "weather", satClass: "weather", limit: 50 },
  { group: "resource", satClass: "earth-obs", limit: 80 },
  { group: "science", satClass: "science", limit: 60 },
  { group: "geo", satClass: "comms", limit: 80 },
  { group: "visual", satClass: "earth-obs", limit: 90 },
];

type CachedEntry = {
  payload: SatellitesApiPayload;
  cachedAtMs: number;
};

type GatewayState = {
  cache: CachedEntry | null;
  inFlight: Promise<CachedEntry | null> | null;
  cooldownUntilMs: number;
};

function createState(): GatewayState {
  return {
    cache: null,
    inFlight: null,
    cooldownUntilMs: 0,
  };
}

const defaultState = createState();

export function normalizeCelesTrakOmmJson(
  rawJson: string,
  satClass: SatelliteClass,
  limit: number,
): Array<SatelliteElement> | null {
  let decoded: ReturnType<typeof JSON.parse>;
  try {
    decoded = JSON.parse(rawJson);
  } catch {
    return null;
  }
  const parsed = ommArraySchema.safeParse(decoded);
  if (!parsed.success) {
    return null;
  }
  const out: Array<SatelliteElement> = [];
  const step = parsed.data.length > limit ? parsed.data.length / limit : 1;
  for (let i = 0; i < parsed.data.length && out.length < limit; i = Math.floor((out.length + 1) * step)) {
    const rec = parsed.data[i];
    if (rec === undefined) {
      break;
    }
    const epochStr = rec.EPOCH.endsWith("Z") ? rec.EPOCH : `${rec.EPOCH}Z`;
    const epochMs = Date.parse(epochStr);
    if (!Number.isFinite(epochMs)) {
      continue;
    }
    const nRadSec = (rec.MEAN_MOTION * Math.PI * 2) / 86_400;
    const semiMajorKm = Math.cbrt(398_600.4418 / (nRadSec * nRadSec));
    const altitudeKm = Math.max(150, semiMajorKm - 6378.137);
    out.push({
      noradId: String(rec.NORAD_CAT_ID).trim(),
      name: rec.OBJECT_NAME.trim().slice(0, 44),
      satClass,
      epochMs,
      meanMotionRevPerDay: rec.MEAN_MOTION,
      eccentricity: rec.ECCENTRICITY,
      inclinationDeg: rec.INCLINATION,
      raanDeg: rec.RA_OF_ASC_NODE,
      argPerigeeDeg: rec.ARG_OF_PERICENTER,
      meanAnomalyDeg: rec.MEAN_ANOMALY,
      periodMin: 1440 / rec.MEAN_MOTION,
      orbitRegime: classifyOrbitRegime(altitudeKm, rec.ECCENTRICITY),
    });
  }
  return out;
}

export function encodeSatellitesPayload(params: {
  freshness: "live" | "stale";
  observedAtMs: number;
  totalTracked: number;
  staleReason: string | null;
  satellites: ReadonlyArray<SatelliteElement>;
}): SatellitesApiPayload {
  const wire: Array<SatelliteWireTuple> = params.satellites.map((s) => [
    s.noradId,
    s.name,
    satClassToIndex(s.satClass),
    Math.trunc(s.epochMs / 1000),
    Math.round(s.meanMotionRevPerDay * 1e6) / 1e6,
    Math.round(s.eccentricity * 1e6) / 1e6,
    Math.round(s.inclinationDeg * 1000) / 1000,
    Math.round(s.raanDeg * 1000) / 1000,
    Math.round(s.argPerigeeDeg * 1000) / 1000,
    Math.round(s.meanAnomalyDeg * 1000) / 1000,
  ]);
  return {
    v: 1,
    provider: "celestrak",
    freshness: params.freshness,
    observedAtMs: Math.trunc(params.observedAtMs),
    totalTracked: Math.max(0, Math.trunc(params.totalTracked)),
    staleReason: params.staleReason,
    satellites: wire,
  };
}

export function decodeSatellitesPayload(rawJson: string): SatellitesSnapshot | null {
  let decoded: ReturnType<typeof JSON.parse>;
  try {
    decoded = JSON.parse(rawJson);
  } catch {
    return null;
  }
  const parsed = satellitesApiPayloadSchema.safeParse(decoded);
  if (!parsed.success) {
    return null;
  }
  const data = parsed.data;
  const satellites: Array<SatelliteElement> = data.satellites.map((row) => {
    const meanMotion = row[4];
    const ecc = row[5];
    const nRadSec = (meanMotion * Math.PI * 2) / 86_400;
    const semiMajorKm = Math.cbrt(398_600.4418 / (nRadSec * nRadSec));
    const altitudeKm = Math.max(150, semiMajorKm - 6378.137);
    return {
      noradId: row[0],
      name: row[1],
      satClass: indexToSatClass(row[2]),
      epochMs: row[3] * 1000,
      meanMotionRevPerDay: meanMotion,
      eccentricity: ecc,
      inclinationDeg: row[6],
      raanDeg: row[7],
      argPerigeeDeg: row[8],
      meanAnomalyDeg: row[9],
      periodMin: 1440 / meanMotion,
      orbitRegime: classifyOrbitRegime(altitudeKm, ecc),
    };
  });
  return {
    provider: data.provider,
    freshness: data.freshness,
    observedAtMs: data.observedAtMs,
    totalTracked: data.totalTracked,
    staleReason: data.staleReason,
    satellites,
  };
}

async function fetchGroup(
  fetchImpl: typeof fetch,
  spec: GroupSpec,
): Promise<{ status: number; items: Array<SatelliteElement> | null }> {
  try {
    const url = `${CELESTRAK_BASE}?GROUP=${spec.group}&FORMAT=json`;
    const res = await fetchImpl(url, {
      method: "GET",
      headers: {
        accept: "application/json",
        "user-agent": USER_AGENT,
      },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return { status: res.status, items: null };
    }
    const text = await res.text();
    if (text.length > 8 * 1024 * 1024) {
      return { status: 502, items: null };
    }
    return { status: 200, items: normalizeCelesTrakOmmJson(text, spec.satClass, spec.limit) };
  } catch {
    return { status: 0, items: null };
  }
}

export type SatellitesGatewayDeps = {
  fetchImpl?: typeof fetch;
  now?: () => number;
};

function buildJsonResponse(
  payload: SatellitesApiPayload,
  cacheTag: "HIT" | "MISS" | "STALE",
  latencyMs: number,
): Response {
  const isStale = payload.freshness === "stale";
  const headers = new Headers({
    "cache-control": isStale ? "no-store" : "public, max-age=1800, s-maxage=21600",
    "x-satellites-provider": payload.provider,
    "x-satellites-cache": cacheTag,
    "x-satellites-latency-ms": String(Math.max(0, Math.round(latencyMs))),
  });
  if (isStale) {
    headers.set("x-data-stale", "true");
  }
  return Response.json(payload, { status: 200, headers });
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

export function createSatellitesGateway(
  deps: SatellitesGatewayDeps = {},
): (request: Request) => Promise<Response> {
  const state = deps.fetchImpl !== undefined || deps.now !== undefined ? createState() : defaultState;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const now = deps.now ?? ((): number => Date.now());

  return async function handleSatellitesRequest(request: Request): Promise<Response> {
    const startedMs = performance.now();
    if (request.method !== "GET") {
      return Response.json(
        { error: "Method not allowed" },
        { status: 405, headers: { allow: "GET", "cache-control": "no-store" } },
      );
    }

    const nowMs = now();
    if (state.cache !== null && nowMs - state.cache.cachedAtMs < CACHE_TTL_MS) {
      return buildJsonResponse(state.cache.payload, "HIT", performance.now() - startedMs);
    }

    const edgeCache = getEdgeCache();
    let requestOrigin = "https://earth.gxspace.tech";
    try {
      requestOrigin = new URL(request.url).origin;
    } catch {
      // Synthetic request fallback.
    }
    const edgeCacheKey = new Request(`${requestOrigin}/api/satellites`, { method: "GET" });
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
        // Proceed to CelesTrak fetch.
      }
    }

    if (nowMs < state.cooldownUntilMs) {
      if (state.cache !== null) {
        return buildJsonResponse(
          { ...state.cache.payload, freshness: "stale", staleReason: "celestrak_cooldown" },
          "STALE",
          performance.now() - startedMs,
        );
      }
      return Response.json(
        { error: "Satellite ephemeris feed temporarily unavailable" },
        { status: 503, headers: { "cache-control": "no-store", "retry-after": "300" } },
      );
    }

    if (state.inFlight === null) {
      state.inFlight = (async (): Promise<CachedEntry | null> => {
        const results = await Promise.allSettled(GROUPS.map((g) => fetchGroup(fetchImpl, g)));
        const byNorad = new Map<string, SatelliteElement>();
        let throttled = false;

        for (let i = 0; i < results.length; i += 1) {
          const outcome = results[i];
          if (outcome === undefined || outcome.status !== "fulfilled") {
            continue;
          }
          if (outcome.value.status === 403 || outcome.value.status === 429) {
            throttled = true;
          }
          const items = outcome.value.items;
          if (items === null) {
            continue;
          }
          for (let j = 0; j < items.length && byNorad.size < MAX_SATELLITES; j += 1) {
            const sat = items[j];
            if (sat !== undefined && !byNorad.has(sat.noradId)) {
              byNorad.set(sat.noradId, sat);
            }
          }
        }

        if (byNorad.size === 0) {
          if (throttled) {
            state.cooldownUntilMs = nowMs + COOLDOWN_MS;
          }
          if (state.cache !== null) {
            return {
              cachedAtMs: state.cache.cachedAtMs,
              payload: {
                ...state.cache.payload,
                freshness: "stale",
                staleReason: throttled ? "celestrak_rate_limited" : "celestrak_unavailable",
              },
            };
          }
          return null;
        }

        const satellites = Array.from(byNorad.values());
        const payload = encodeSatellitesPayload({
          freshness: "live",
          observedAtMs: nowMs,
          totalTracked: satellites.length,
          staleReason: null,
          satellites,
        });
        const entry: CachedEntry = { payload, cachedAtMs: nowMs };
        state.cache = entry;
        return entry;
      })().finally(() => {
        state.inFlight = null;
      });
    }

    const result = await state.inFlight;
    if (result === null) {
      return Response.json(
        { error: "Satellite ephemeris feed temporarily unavailable" },
        { status: 503, headers: { "cache-control": "no-store", "retry-after": "120" } },
      );
    }
    const response = buildJsonResponse(
      result.payload,
      result.payload.freshness === "stale" ? "STALE" : "MISS",
      performance.now() - startedMs,
    );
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

export const handleSatellitesRequest = createSatellitesGateway();
