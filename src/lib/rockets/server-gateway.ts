import { z } from "zod";

import { launchesApiPayloadSchema } from "./types";
import type {
  LaunchesApiPayload,
  LaunchesSnapshot,
  LaunchEventKind,
  LaunchFeedProvider,
  RocketLaunchRecord,
} from "./types";

const LL2_BASE = "https://ll.thespacedevs.com/2.3.0/launches/";
const LL2_DEV_BASE = "https://lldev.thespacedevs.com/2.3.0/launches/";
const ROCKETLAUNCH_LIVE_URL = "https://fdo.rocketlaunch.live/json/launches/next/5";
const CACHE_TTL_MS = 15 * 60_000;
const COOLDOWN_MS = 10 * 60_000;
const UPSTREAM_TIMEOUT_MS = 4500;
const USER_AGENT = "GX-EARTH/0.9.6 (+https://earth.gxspace.tech)";

// Real spaceport pad coordinates used when RocketLaunch.Live omits raw lat/lng fields.
// Unknown locations are skipped rather than guessing positions.
const SPACEPORT_COORDS: ReadonlyArray<{ match: string; lat: number; lng: number; az: number }> = [
  { match: "kennedy space center", lat: 28.608, lng: -80.604, az: 52 },
  { match: "cape canaveral", lat: 28.562, lng: -80.577, az: 88 },
  { match: "vandenberg", lat: 34.632, lng: -120.611, az: 186 },
  { match: "starbase", lat: 25.997, lng: -97.157, az: 95 },
  { match: "wallops", lat: 37.834, lng: -75.488, az: 118 },
  { match: "kodiak", lat: 57.435, lng: -152.339, az: 175 },
  { match: "guiana space centre", lat: 5.239, lng: -52.769, az: 88 },
  { match: "kourou", lat: 5.239, lng: -52.769, az: 88 },
  { match: "baikonur", lat: 45.92, lng: 63.342, az: 64 },
  { match: "plesetsk", lat: 62.927, lng: 40.457, az: 42 },
  { match: "vostochny", lat: 51.884, lng: 128.334, az: 112 },
  { match: "jiuquan", lat: 40.96, lng: 100.298, az: 108 },
  { match: "wenchang", lat: 19.614, lng: 110.951, az: 104 },
  { match: "xichang", lat: 28.246, lng: 102.027, az: 98 },
  { match: "taiyuan", lat: 38.849, lng: 111.608, az: 176 },
  { match: "tanegashima", lat: 30.401, lng: 130.978, az: 112 },
  { match: "uchinoura", lat: 31.251, lng: 131.082, az: 106 },
  { match: "mahia", lat: -39.261, lng: 177.865, az: 162 },
  { match: "satish dhawan", lat: 13.72, lng: 80.23, az: 138 },
  { match: "sriharikota", lat: 13.72, lng: 80.23, az: 138 },
  { match: "naro", lat: 34.432, lng: 127.535, az: 170 },
  { match: "alcantara", lat: -2.373, lng: -44.396, az: 86 },
  { match: "andoya", lat: 69.294, lng: 16.02, az: 352 },
  { match: "saxavord", lat: 60.818, lng: -0.771, az: 4 },
  { match: "esrange", lat: 67.893, lng: 21.104, az: 12 },
  { match: "broglio", lat: -2.995, lng: 40.194, az: 90 },
  { match: "bowen", lat: -19.991, lng: 148.099, az: 82 },
];

const ll2LaunchItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  net: z.string().nullable().optional(),
  status: z
    .object({
      id: z.number().int().optional(),
      abbrev: z.string().optional(),
      name: z.string().optional(),
    })
    .nullable()
    .optional(),
  rocket: z
    .object({
      configuration: z
        .object({
          name: z.string().optional(),
        })
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
  launch_service_provider: z
    .object({
      name: z.string().optional(),
    })
    .nullable()
    .optional(),
  mission: z
    .object({
      orbit: z
        .object({
          abbrev: z.string().optional(),
          name: z.string().optional(),
        })
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
  pad: z
    .object({
      name: z.string().optional(),
      latitude: z.union([z.number(), z.string()]).nullable().optional(),
      longitude: z.union([z.number(), z.string()]).nullable().optional(),
      country: z
        .object({
          name: z.string().optional(),
        })
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
});

const ll2ResponseSchema = z.object({
  results: z.array(ll2LaunchItemSchema),
});

const rllLaunchItemSchema = z.object({
  id: z.union([z.number(), z.string()]),
  name: z.string().min(1),
  sort_date: z.union([z.string(), z.number()]).nullable().optional(),
  win_open: z.string().nullable().optional(),
  t0: z.string().nullable().optional(),
  suborbital: z.boolean().nullable().optional(),
  provider: z.object({ name: z.string().optional() }).nullable().optional(),
  vehicle: z.object({ name: z.string().optional() }).nullable().optional(),
  pad: z
    .object({
      name: z.string().optional(),
      location: z
        .object({
          name: z.string().optional(),
          country: z.string().optional(),
          slug: z.string().optional(),
        })
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
});

const rllResponseSchema = z.object({
  result: z.array(rllLaunchItemSchema),
});

function inferAzimuthFromOrbit(orbitAbbrev: string, padLat: number): number {
  const upper = orbitAbbrev.toUpperCase();
  if (upper.includes("SSO") || upper.includes("PO") || upper.includes("POLAR")) {
    return padLat >= 0 ? 185 : 170;
  }
  if (upper.includes("ISS") || upper.includes("51")) {
    return 52;
  }
  return 90;
}

function classifyLl2EventKind(
  statusId: number | undefined,
  netMs: number,
  nowMs: number,
): LaunchEventKind {
  if (statusId === 6) {
    return "active";
  }
  if (statusId === 3 || statusId === 4 || statusId === 7) {
    return "historical";
  }
  const deltaSec = (nowMs - netMs) / 1000;
  if (deltaSec >= 0 && deltaSec <= 600) {
    return "active";
  }
  return netMs < nowMs ? "historical" : "upcoming";
}

export function normalizeLaunchLibraryJson(
  rawJson: string,
  nowMs: number,
): Array<RocketLaunchRecord> | null {
  let decoded: ReturnType<typeof JSON.parse>;
  try {
    decoded = JSON.parse(rawJson);
  } catch {
    return null;
  }
  const parsed = ll2ResponseSchema.safeParse(decoded);
  if (!parsed.success) {
    return null;
  }
  const out: Array<RocketLaunchRecord> = [];
  for (let i = 0; i < parsed.data.results.length; i += 1) {
    const item = parsed.data.results[i];
    if (item === undefined) {
      continue;
    }
    const rawLat = item.pad?.latitude;
    const rawLng = item.pad?.longitude;
    const padLat = rawLat === null || rawLat === undefined ? Number.NaN : Number(rawLat);
    const padLng = rawLng === null || rawLng === undefined ? Number.NaN : Number(rawLng);
    if (
      !Number.isFinite(padLat) ||
      !Number.isFinite(padLng) ||
      Math.abs(padLat) > 90 ||
      Math.abs(padLng) > 180
    ) {
      continue;
    }
    const netMs =
      item.net !== null && item.net !== undefined && Number.isFinite(Date.parse(item.net))
        ? Date.parse(item.net)
        : nowMs;
    const orbit = item.mission?.orbit?.abbrev ?? item.mission?.orbit?.name ?? "LEO";
    const statusId = item.status?.id;
    const eventKind = classifyLl2EventKind(statusId, netMs, nowMs);
    out.push({
      id: item.id.slice(0, 64),
      name: item.name.slice(0, 118),
      vehicle: (item.rocket?.configuration?.name ?? "Orbital Launch Vehicle").slice(0, 64),
      agency: (item.launch_service_provider?.name ?? "Launch Provider").slice(0, 64),
      padName: (item.pad?.name ?? "Launch Complex").slice(0, 96),
      country: (item.pad?.country?.name ?? "").slice(0, 48),
      padLat,
      padLng,
      azimuthDeg: inferAzimuthFromOrbit(orbit, padLat),
      targetOrbit: orbit.slice(0, 32),
      apexKm:
        orbit.toUpperCase().includes("GTO") || orbit.toUpperCase().includes("GEO") ? 600 : 450,
      netMs,
      statusLabel: (item.status?.abbrev ?? item.status?.name ?? eventKind.toUpperCase()).slice(
        0,
        48,
      ),
      eventKind,
      cycleOffsetSec: 0,
    });
  }
  return out;
}

function resolveSpaceport(
  locName: string,
  locSlug: string,
): { lat: number; lng: number; az: number } | null {
  const haystack = `${locName} ${locSlug}`.toLowerCase();
  for (let i = 0; i < SPACEPORT_COORDS.length; i += 1) {
    const entry = SPACEPORT_COORDS[i];
    if (entry !== undefined && haystack.includes(entry.match)) {
      return { lat: entry.lat, lng: entry.lng, az: entry.az };
    }
  }
  return null;
}

export function normalizeRocketLaunchLiveJson(
  rawJson: string,
  nowMs: number,
): Array<RocketLaunchRecord> | null {
  let decoded: ReturnType<typeof JSON.parse>;
  try {
    decoded = JSON.parse(rawJson);
  } catch {
    return null;
  }
  const parsed = rllResponseSchema.safeParse(decoded);
  if (!parsed.success) {
    return null;
  }
  const out: Array<RocketLaunchRecord> = [];
  for (let i = 0; i < parsed.data.result.length; i += 1) {
    const item = parsed.data.result[i];
    if (item === undefined) {
      continue;
    }
    const locName = item.pad?.location?.name ?? "";
    const locSlug = item.pad?.location?.slug ?? "";
    const coords = resolveSpaceport(locName, locSlug);
    if (coords === null) {
      continue;
    }
    const dateCandidate = item.t0 ?? item.win_open ?? null;
    let netMs = nowMs;
    if (dateCandidate !== null && Number.isFinite(Date.parse(dateCandidate))) {
      netMs = Date.parse(dateCandidate);
    } else if (item.sort_date !== null && item.sort_date !== undefined) {
      const sec = Number(item.sort_date);
      if (Number.isFinite(sec) && sec > 0) {
        netMs = Math.trunc(sec * 1000);
      }
    }
    const padLabel = [locName, item.pad?.name ?? ""].filter((s) => s.length > 0).join(" · ");
    out.push({
      id: `rll-${String(item.id)}`.slice(0, 64),
      name: item.name.slice(0, 118),
      vehicle: (item.vehicle?.name ?? "Launch Vehicle").slice(0, 64),
      agency: (item.provider?.name ?? "Launch Provider").slice(0, 64),
      padName: (padLabel.length > 0 ? padLabel : "Launch Complex").slice(0, 96),
      country: (item.pad?.location?.country ?? "").slice(0, 48),
      padLat: coords.lat,
      padLng: coords.lng,
      azimuthDeg: coords.az,
      targetOrbit: item.suborbital === true ? "Suborbital" : "LEO",
      apexKm: item.suborbital === true ? 220 : 450,
      netMs,
      statusLabel: "UPCOMING",
      eventKind: netMs < nowMs ? "historical" : "upcoming",
      cycleOffsetSec: 0,
    });
  }
  return out;
}

export function decodeLaunchesPayload(rawJson: string): LaunchesSnapshot | null {
  let decoded: ReturnType<typeof JSON.parse>;
  try {
    decoded = JSON.parse(rawJson);
  } catch {
    return null;
  }
  const parsed = launchesApiPayloadSchema.safeParse(decoded);
  if (!parsed.success) {
    return null;
  }
  return {
    provider: parsed.data.provider,
    freshness: parsed.data.freshness,
    observedAtMs: parsed.data.observedAtMs,
    staleReason: parsed.data.staleReason,
    launches: parsed.data.launches,
  };
}

type CachedEntry = {
  payload: LaunchesApiPayload;
  cachedAtMs: number;
};

type GatewayState = {
  cache: CachedEntry | null;
  inFlight: Promise<CachedEntry | null> | null;
  cooldownUntilMs: number;
};

function createState(): GatewayState {
  return { cache: null, inFlight: null, cooldownUntilMs: 0 };
}

const defaultState = createState();

function readToken(): string {
  if (!("process" in globalThis)) {
    return "";
  }
  return (process.env["LL2_API_TOKEN"] ?? "").trim();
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

export type LaunchesGatewayDeps = {
  fetchImpl?: typeof fetch;
  now?: () => number;
};

function buildResponse(
  payload: LaunchesApiPayload,
  cacheTag: "HIT" | "MISS" | "STALE" | "FALLBACK",
  latencyMs: number,
): Response {
  const isStale = payload.freshness === "stale";
  const headers = new Headers({
    "cache-control": isStale ? "no-store" : "public, max-age=300, s-maxage=900",
    "x-launches-provider": payload.provider,
    "x-launches-cache": cacheTag,
    "x-launches-latency-ms": String(Math.max(0, Math.round(latencyMs))),
  });
  if (isStale) {
    headers.set("x-data-stale", "true");
  }
  return Response.json(payload, { status: 200, headers });
}

type ProviderFetchResult = {
  provider: Exclude<LaunchFeedProvider, "demo">;
  launches: Array<RocketLaunchRecord> | null;
  rateLimited: boolean;
  reason: string | null;
};

async function tryLl2Provider(
  fetchImpl: typeof fetch,
  baseUrl: string,
  provider: "launch-library-2" | "launch-library-2-dev",
  nowMs: number,
  includeToken: boolean,
): Promise<ProviderFetchResult> {
  try {
    const fromIso = new Date(nowMs - 30 * 86_400_000).toISOString();
    const toIso = new Date(nowMs + 45 * 86_400_000).toISOString();
    const url = `${baseUrl}?limit=24&ordering=-net&net__gte=${encodeURIComponent(fromIso)}&net__lte=${encodeURIComponent(toIso)}`;
    const headers = new Headers({ accept: "application/json", "user-agent": USER_AGENT });
    if (includeToken) {
      const token = readToken();
      if (token.length > 0) {
        headers.set("authorization", `Token ${token}`);
      }
    }
    const res = await fetchImpl(url, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (res.status === 429) {
      await res.body?.cancel().catch(() => {});
      return { provider, launches: null, rateLimited: true, reason: `${provider}_rate_limited` };
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return {
        provider,
        launches: null,
        rateLimited: false,
        reason: `${provider}_http_${String(res.status)}`,
      };
    }
    const launches = normalizeLaunchLibraryJson(await res.text(), nowMs);
    if (launches === null || launches.length === 0) {
      return { provider, launches: null, rateLimited: false, reason: `${provider}_empty` };
    }
    return { provider, launches, rateLimited: false, reason: null };
  } catch {
    return { provider, launches: null, rateLimited: false, reason: `${provider}_network_error` };
  }
}

async function tryRocketLaunchLive(
  fetchImpl: typeof fetch,
  nowMs: number,
): Promise<ProviderFetchResult> {
  try {
    const res = await fetchImpl(ROCKETLAUNCH_LIVE_URL, {
      method: "GET",
      headers: { accept: "application/json", "user-agent": USER_AGENT },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return {
        provider: "rocketlaunch-live",
        launches: null,
        rateLimited: res.status === 429,
        reason: `rll_http_${String(res.status)}`,
      };
    }
    const launches = normalizeRocketLaunchLiveJson(await res.text(), nowMs);
    if (launches === null || launches.length === 0) {
      return {
        provider: "rocketlaunch-live",
        launches: null,
        rateLimited: false,
        reason: "rll_empty",
      };
    }
    return { provider: "rocketlaunch-live", launches, rateLimited: false, reason: null };
  } catch {
    return {
      provider: "rocketlaunch-live",
      launches: null,
      rateLimited: false,
      reason: "rll_network_error",
    };
  }
}

export function createLaunchesGateway(
  deps: LaunchesGatewayDeps = {},
): (request: Request) => Promise<Response> {
  const state =
    deps.fetchImpl !== undefined || deps.now !== undefined ? createState() : defaultState;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const now = deps.now ?? ((): number => Date.now());

  return async function handleLaunchesRequest(request: Request): Promise<Response> {
    const startedMs = performance.now();
    if (request.method !== "GET") {
      return Response.json(
        { error: "Method not allowed" },
        { status: 405, headers: { allow: "GET", "cache-control": "no-store" } },
      );
    }

    const nowMs = now();
    if (state.cache !== null && nowMs - state.cache.cachedAtMs < CACHE_TTL_MS) {
      return buildResponse(state.cache.payload, "HIT", performance.now() - startedMs);
    }

    const edgeCache = getEdgeCache();
    let requestOrigin = "https://earth.gxspace.tech";
    try {
      requestOrigin = new URL(request.url).origin;
    } catch {
      // Fallback origin for synthetic test requests.
    }
    const edgeCacheKey = new Request(`${requestOrigin}/api/launches`, { method: "GET" });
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
        // Proceed to origin cascade.
      }
    }

    if (state.inFlight === null) {
      state.inFlight = (async (): Promise<CachedEntry | null> => {
        const reasons: Array<string> = [];
        // 1. Primary Launch Library 2 (skipped while cooling down from 429).
        if (nowMs >= state.cooldownUntilMs) {
          const primary = await tryLl2Provider(
            fetchImpl,
            LL2_BASE,
            "launch-library-2",
            nowMs,
            true,
          );
          if (primary.launches !== null) {
            const payload: LaunchesApiPayload = {
              v: 1,
              provider: primary.provider,
              freshness: "live",
              observedAtMs: nowMs,
              staleReason: null,
              launches: primary.launches,
            };
            const entry: CachedEntry = { payload, cachedAtMs: nowMs };
            state.cache = entry;
            return entry;
          }
          if (primary.rateLimited) {
            state.cooldownUntilMs = nowMs + COOLDOWN_MS;
          }
          if (primary.reason !== null) {
            reasons.push(primary.reason);
          }
        } else {
          reasons.push("ll2_cooldown");
        }

        // 2. Fallback 1: LL2 Dev Mirror (same real v2.3 schema, avoids shared-IP 15 req/hr limit).
        const devMirror = await tryLl2Provider(
          fetchImpl,
          LL2_DEV_BASE,
          "launch-library-2-dev",
          nowMs,
          false,
        );
        if (devMirror.launches !== null) {
          const payload: LaunchesApiPayload = {
            v: 1,
            provider: devMirror.provider,
            freshness: "live",
            observedAtMs: nowMs,
            staleReason: reasons.length > 0 ? reasons.join(",") : null,
            launches: devMirror.launches,
          };
          const entry: CachedEntry = { payload, cachedAtMs: nowMs };
          state.cache = entry;
          return entry;
        }
        if (devMirror.reason !== null) {
          reasons.push(devMirror.reason);
        }

        // 3. Fallback 2: RocketLaunch.Live upcoming schedule (real verified pads only).
        const rll = await tryRocketLaunchLive(fetchImpl, nowMs);
        if (rll.launches !== null) {
          const payload: LaunchesApiPayload = {
            v: 1,
            provider: rll.provider,
            freshness: "live",
            observedAtMs: nowMs,
            staleReason: reasons.length > 0 ? reasons.join(",") : null,
            launches: rll.launches,
          };
          const entry: CachedEntry = { payload, cachedAtMs: nowMs };
          state.cache = entry;
          return entry;
        }
        if (rll.reason !== null) {
          reasons.push(rll.reason);
        }

        // 4. Stale last-good snapshot rather than failing with 503.
        if (state.cache !== null) {
          return {
            cachedAtMs: state.cache.cachedAtMs,
            payload: {
              ...state.cache.payload,
              freshness: "stale",
              staleReason: reasons.join(",") || "launches_unavailable",
            },
          };
        }
        return null;
      })().finally(() => {
        state.inFlight = null;
      });
    }

    const result = await state.inFlight;
    if (result === null) {
      return Response.json(
        { error: "Launch feeds are temporarily unavailable" },
        { status: 503, headers: { "cache-control": "no-store", "retry-after": "120" } },
      );
    }
    const cacheTag =
      result.payload.freshness === "stale"
        ? "STALE"
        : result.payload.provider === "launch-library-2"
          ? "MISS"
          : "FALLBACK";
    const response = buildResponse(result.payload, cacheTag, performance.now() - startedMs);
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

export const handleLaunchesRequest = createLaunchesGateway();
