import { z } from "zod";

import { launchesApiPayloadSchema } from "./types";
import type {
  LaunchesApiPayload,
  LaunchesSnapshot,
  LaunchEventKind,
  RocketLaunchRecord,
} from "./types";

const LL2_BASE = "https://ll.thespacedevs.com/2.3.0/launches/";
const CACHE_TTL_MS = 15 * 60_000;
const COOLDOWN_MS = 10 * 60_000;
const UPSTREAM_TIMEOUT_MS = 10_000;
const USER_AGENT = "GX-EARTH/0.9.5 (+https://earth.gxspace.tech)";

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

function classifyLl2EventKind(statusId: number | undefined, netMs: number, nowMs: number): LaunchEventKind {
  // LL2 status IDs: 6 = In Flight, 3/4/7 = Success/Failure/Partial (historical), 1/2/8 = Go/TBD/TBC (upcoming).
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
    if (!Number.isFinite(padLat) || !Number.isFinite(padLng) || Math.abs(padLat) > 90 || Math.abs(padLng) > 180) {
      continue;
    }
    const netMs = item.net !== null && item.net !== undefined && Number.isFinite(Date.parse(item.net))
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
      apexKm: orbit.toUpperCase().includes("GTO") || orbit.toUpperCase().includes("GEO") ? 600 : 450,
      netMs,
      statusLabel: (item.status?.abbrev ?? item.status?.name ?? eventKind.toUpperCase()).slice(0, 48),
      eventKind,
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

export type LaunchesGatewayDeps = {
  fetchImpl?: typeof fetch;
  now?: () => number;
};

function buildResponse(
  payload: LaunchesApiPayload,
  cacheTag: "HIT" | "MISS" | "STALE",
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

export function createLaunchesGateway(
  deps: LaunchesGatewayDeps = {},
): (request: Request) => Promise<Response> {
  const state = deps.fetchImpl !== undefined || deps.now !== undefined ? createState() : defaultState;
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

    if (nowMs < state.cooldownUntilMs) {
      if (state.cache !== null) {
        return buildResponse(
          { ...state.cache.payload, freshness: "stale", staleReason: "ll2_cooldown" },
          "STALE",
          performance.now() - startedMs,
        );
      }
      return Response.json(
        { error: "Launch feed temporarily rate limited" },
        { status: 503, headers: { "cache-control": "no-store", "retry-after": "180" } },
      );
    }

    if (state.inFlight === null) {
      state.inFlight = (async (): Promise<CachedEntry | null> => {
        try {
          const fromIso = new Date(nowMs - 30 * 86_400_000).toISOString();
          const toIso = new Date(nowMs + 45 * 86_400_000).toISOString();
          const url = `${LL2_BASE}?limit=30&ordering=-net&net__gte=${encodeURIComponent(fromIso)}&net__lte=${encodeURIComponent(toIso)}`;
          const headers = new Headers({
            accept: "application/json",
            "user-agent": USER_AGENT,
          });
          const token = readToken();
          if (token.length > 0) {
            headers.set("authorization", `Token ${token}`);
          }
          const res = await fetchImpl(url, {
            method: "GET",
            headers,
            signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
          });
          if (res.status === 429) {
            state.cooldownUntilMs = nowMs + COOLDOWN_MS;
            await res.body?.cancel().catch(() => {});
            if (state.cache !== null) {
              return {
                cachedAtMs: state.cache.cachedAtMs,
                payload: { ...state.cache.payload, freshness: "stale", staleReason: "ll2_rate_limited" },
              };
            }
            return null;
          }
          if (!res.ok) {
            await res.body?.cancel().catch(() => {});
            return null;
          }
          const text = await res.text();
          const launches = normalizeLaunchLibraryJson(text, nowMs);
          if (launches === null || launches.length === 0) {
            return null;
          }
          const payload: LaunchesApiPayload = {
            v: 1,
            provider: "launch-library-2",
            freshness: "live",
            observedAtMs: nowMs,
            staleReason: null,
            launches,
          };
          const entry: CachedEntry = { payload, cachedAtMs: nowMs };
          state.cache = entry;
          return entry;
        } catch {
          if (state.cache !== null) {
            return {
              cachedAtMs: state.cache.cachedAtMs,
              payload: { ...state.cache.payload, freshness: "stale", staleReason: "ll2_network_error" },
            };
          }
          return null;
        }
      })().finally(() => {
        state.inFlight = null;
      });
    }

    const result = await state.inFlight;
    if (result === null) {
      return Response.json(
        { error: "Launch feed temporarily unavailable" },
        { status: 503, headers: { "cache-control": "no-store", "retry-after": "120" } },
      );
    }
    return buildResponse(
      result.payload,
      result.payload.freshness === "stale" ? "STALE" : "MISS",
      performance.now() - startedMs,
    );
  };
}

export const handleLaunchesRequest = createLaunchesGateway();
