import { z } from "zod";

import { classifyOrbitRegime, propagateSatellite } from "./orbital-math";
import {
  indexToSatClass,
  satClassToIndex,
  satellitesApiPayloadSchema,
} from "./types";
import type {
  SatelliteClass,
  SatelliteElement,
  SatellitesApiPayload,
  SatellitesDiagnosticsMeta,
  SatellitesSnapshot,
  SatelliteWireTuple,
} from "./types";

const CELESTRAK_BASE = "https://celestrak.org/NORAD/elements/gp.php";
const CACHE_TTL_MS = 6 * 3_600_000;
const COOLDOWN_MS = 10 * 60_000;
const UPSTREAM_TIMEOUT_MS = 6500;
const GROUP_FETCH_BATCH_SIZE = 4;
const MAX_SATELLITES = 960;
const COLOCATED_MIN_DIST_3D = 0.012;
const USER_AGENT = "GX-EARTH/0.9.12 (+https://earth.gxspace.tech)";

const PRIMARY_STATION_IDS = new Set(["25544", "48274"]);
const DOCKED_OR_DEBRIS_PATTERN =
  /(?:\bNAUKA\b|\bWENTIAN\b|\bMENGTIAN\b|\bPOISK\b|\bRASSVET\b|\bPRICHAL\b|\bPROGRESS[-\s]|\bSOYUZ[-\s]|\bCYGNUS\b|\bCREW\s+DRAGON\b|\bCARGO\s+DRAGON\b|\bDRAGON\s+CRS\b|\bTIANZHOU[-\s]|\bSHENZHOU[-\s]|\bSTARLINER\b|\bHTV[-\s]|\bR\/B(?:\s|$)|\bDEB(?:\s|$)|\bDEBRIS\b)/iu;

export type ColocatedDedupeResult = {
  satellites: Array<SatelliteElement>;
  colocatedFilteredCount: number;
};

export function isDockedOrDebrisSatellite(name: string, noradId: string): boolean {
  if (PRIMARY_STATION_IDS.has(noradId)) {
    return false;
  }
  return DOCKED_OR_DEBRIS_PATTERN.test(name);
}

export function deduplicateColocatedSatellites(
  candidates: ReadonlyArray<SatelliteElement>,
  nowMs: number,
  minSeparation3D: number = COLOCATED_MIN_DIST_3D,
): ColocatedDedupeResult {
  const minSq = minSeparation3D * minSeparation3D;
  const accepted: Array<SatelliteElement> = [];
  const acceptedPos: Array<readonly [number, number, number]> = [];
  let colocatedFilteredCount = 0;

  for (let i = 0; i < candidates.length; i += 1) {
    const sat = candidates[i];
    if (sat === undefined) {
      continue;
    }
    const prop = propagateSatellite(sat, nowMs);
    let collides = false;
    for (let j = 0; j < acceptedPos.length; j += 1) {
      const prev = acceptedPos[j];
      if (prev === undefined) {
        continue;
      }
      const dx = prop.localX - prev[0];
      const dy = prop.localY - prev[1];
      const dz = prop.localZ - prev[2];
      if (dx * dx + dy * dy + dz * dz < minSq) {
        collides = true;
        break;
      }
    }
    if (collides) {
      colocatedFilteredCount += 1;
      continue;
    }
    accepted.push(sat);
    acceptedPos.push([prop.localX, prop.localY, prop.localZ]);
  }

  return { satellites: accepted, colocatedFilteredCount };
}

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
  { group: "galileo", satClass: "navigation", limit: 32 },
  { group: "glo-ops", satClass: "navigation", limit: 32 },
  { group: "beidou", satClass: "navigation", limit: 40 },
  { group: "weather", satClass: "weather", limit: 65 },
  { group: "resource", satClass: "earth-obs", limit: 110 },
  { group: "science", satClass: "science", limit: 50 },
  { group: "visual", satClass: "earth-obs", limit: 110 },
  { group: "planet", satClass: "earth-obs", limit: 80 },
  { group: "spire", satClass: "weather", limit: 60 },
  { group: "iridium-NEXT", satClass: "comms", limit: 75 },
  { group: "oneweb", satClass: "comms", limit: 160 },
  { group: "geo", satClass: "comms", limit: 140 },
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

type ParsedOmmGroup = {
  items: Array<SatelliteElement>;
  rawCount: number;
  dockedFilteredCount: number;
};

function parseCelesTrakGroupJson(
  rawJson: string,
  satClass: SatelliteClass,
  limit: number,
): ParsedOmmGroup | null {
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
  const eligible: Array<(typeof parsed.data)[number]> = [];
  let dockedFilteredCount = 0;
  for (let i = 0; i < parsed.data.length; i += 1) {
    const rec = parsed.data[i];
    if (rec === undefined) {
      continue;
    }
    const noradId = String(rec.NORAD_CAT_ID).trim();
    const name = rec.OBJECT_NAME.trim();
    if (isDockedOrDebrisSatellite(name, noradId)) {
      dockedFilteredCount += 1;
      continue;
    }
    eligible.push(rec);
  }

  const orderedEligible =
    eligible.length > limit && limit > 0
      ? eligible.toSorted((a, b) => {
          const phaseA = (((a.RA_OF_ASC_NODE + a.ARG_OF_PERICENTER + a.MEAN_ANOMALY) % 360) + 360) % 360;
          const phaseB = (((b.RA_OF_ASC_NODE + b.ARG_OF_PERICENTER + b.MEAN_ANOMALY) % 360) + 360) % 360;
          return phaseA - phaseB;
        })
      : eligible;

  const out: Array<SatelliteElement> = [];
  const targetCount = Math.min(orderedEligible.length, Math.max(0, limit));
  const step = orderedEligible.length > limit && limit > 0 ? orderedEligible.length / limit : 1;
  for (let k = 0; k < targetCount; k += 1) {
    const rec = orderedEligible[Math.floor(k * step)];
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
  return {
    items: out,
    rawCount: parsed.data.length,
    dockedFilteredCount,
  };
}

export function normalizeCelesTrakOmmJson(
  rawJson: string,
  satClass: SatelliteClass,
  limit: number,
): Array<SatelliteElement> | null {
  const parsed = parseCelesTrakGroupJson(rawJson, satClass, limit);
  return parsed === null ? null : parsed.items;
}

export function encodeSatellitesPayload(params: {
  freshness: "live" | "stale";
  observedAtMs: number;
  totalTracked: number;
  staleReason: string | null;
  satellites: ReadonlyArray<SatelliteElement>;
  diagnostics?: SatellitesDiagnosticsMeta | undefined;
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
    diagnostics: params.diagnostics,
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
    diagnostics: data.diagnostics,
  };
}

type FetchGroupResult = {
  status: number;
  parsed: ParsedOmmGroup | null;
};

async function fetchGroup(
  fetchImpl: typeof fetch,
  spec: GroupSpec,
): Promise<FetchGroupResult> {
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
      return { status: res.status, parsed: null };
    }
    const text = await res.text();
    if (text.length > 8 * 1024 * 1024) {
      return { status: 502, parsed: null };
    }
    return { status: 200, parsed: parseCelesTrakGroupJson(text, spec.satClass, spec.limit) };
  } catch {
    return { status: 0, parsed: null };
  }
}

async function fetchGroupsInBatches(
  fetchImpl: typeof fetch,
  groups: ReadonlyArray<GroupSpec>,
  batchSize: number,
  start = 0,
  acc: Array<PromiseSettledResult<FetchGroupResult>> = [],
): Promise<Array<PromiseSettledResult<FetchGroupResult>>> {
  if (start >= groups.length) {
    return acc;
  }
  const batch = groups.slice(start, start + batchSize);
  const batchResults = await Promise.allSettled(batch.map((g) => fetchGroup(fetchImpl, g)));
  for (let b = 0; b < batchResults.length; b += 1) {
    const item = batchResults[b];
    if (item !== undefined) {
      acc.push(item);
    }
  }
  return fetchGroupsInBatches(fetchImpl, groups, batchSize, start + batchSize, acc);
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
        // Fetch in bounded batches of 4 to stay safely under Cloudflare Workers' 6-socket cap.
        const results = await fetchGroupsInBatches(fetchImpl, GROUPS, GROUP_FETCH_BATCH_SIZE);
        const byNorad = new Map<string, SatelliteElement>();
        let throttled = false;
        let receivedCount = 0;
        let dockedFilteredCount = 0;

        for (let i = 0; i < results.length; i += 1) {
          const outcome = results[i];
          if (outcome === undefined || outcome.status !== "fulfilled") {
            continue;
          }
          if (outcome.value.status === 403 || outcome.value.status === 429) {
            throttled = true;
          }
          const groupParsed = outcome.value.parsed;
          if (groupParsed === null) {
            continue;
          }
          receivedCount += groupParsed.rawCount;
          dockedFilteredCount += groupParsed.dockedFilteredCount;
          for (let j = 0; j < groupParsed.items.length; j += 1) {
            const sat = groupParsed.items[j];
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

        const uniqueIdCount = byNorad.size;
        const deduped = deduplicateColocatedSatellites(Array.from(byNorad.values()), nowMs);
        const satellites = deduped.satellites.slice(0, MAX_SATELLITES);
        const payload = encodeSatellitesPayload({
          freshness: "live",
          observedAtMs: nowMs,
          totalTracked: satellites.length,
          staleReason: null,
          satellites,
          diagnostics: {
            receivedCount,
            uniqueIdCount,
            dockedFilteredCount,
            colocatedFilteredCount: deduped.colocatedFilteredCount,
          },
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
