import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import type { DataMode } from "@/lib/data-mode";
import { DEMO_AIRCRAFT_COUNT, generateDemoFlightsSnapshot } from "./demo-flights";
import { FlightBufferStore } from "./flight-store";
import { decodeFlightsPayload } from "./normalize";
import type {
  FlightCoverage,
  FlightFeedProvider,
  FlightsSnapshot,
} from "./types";

const FLIGHT_POLL_INTERVAL_MS = 15_000;
const FLIGHT_STALE_TIME_MS = 10_000;
const DEMO_SNAPSHOT_INTERVAL_MS = 6000;
const REGIONAL_REFETCH_CHECK_MS = 2000;
const REGIONAL_REFETCH_MIN_GAP_MS = 6000;
const REGIONAL_REFETCH_MIN_DEG = 4.2;

function angularDistanceDeg(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const lat1 = a.lat * rad;
  const lat2 = b.lat * rad;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * Math.asin(Math.min(1, Math.sqrt(h))) * (180 / Math.PI);
}

export type LiveFlightsStatus = "off" | "loading" | "live" | "stale" | "offline" | "error" | "demo";

export type LiveFlightsController = {
  enabled: boolean;
  dataMode: DataMode;
  status: LiveFlightsStatus;
  provider: FlightFeedProvider | null;
  coverage: FlightCoverage | null;
  count: number;
  generatedCount: number;
  totalTracked: number;
  observedAtMs: number | null;
  staleReason: string | null;
  responseTimeMs: number | null;
  cacheStatus: string;
  lastError: string | null;
  store: FlightBufferStore;
};

type FetchFlightsResult = {
  snapshot: FlightsSnapshot;
  responseTimeMs: number;
  cacheStatus: string;
  stage: "fast" | "full";
};

async function fetchFlightsSnapshot(
  anchor: { lat: number; lng: number },
  stage: "fast" | "full",
  signal: AbortSignal,
): Promise<FetchFlightsResult> {
  const startedMs = performance.now();
  const params = new URLSearchParams({
    stage,
    limit: "1500",
    lat: String(Math.round(anchor.lat / 4) * 4),
    lng: String(Math.round(anchor.lng / 4) * 4),
  });
  const response = await fetch(`/api/flights?${params.toString()}`, {
    method: "GET",
    headers: { accept: "application/json" },
    signal,
  });
  if (!response.ok) {
    throw new Error(`Flights HTTP ${String(response.status)}`);
  }
  const rawText = await response.text();
  const decoded = decodeFlightsPayload(rawText);
  if (decoded === null) {
    throw new Error("Invalid flights payload");
  }
  const respStage = response.headers.get("x-flights-stage") === "fast" ? "fast" : "full";
  return {
    snapshot: decoded,
    responseTimeMs: Math.round(performance.now() - startedMs),
    cacheStatus: response.headers.get("x-flights-cache") ?? "UNKNOWN",
    stage: respStage,
  };
}

export function useLiveFlights(params: {
  enabled: boolean;
  dataMode: DataMode;
  isOnline: boolean;
  demoCount?: number;
  cameraAnchorRef: { current: { lat: number; lng: number } };
}): LiveFlightsController {
  const {
    enabled,
    dataMode,
    isOnline,
    demoCount = DEMO_AIRCRAFT_COUNT,
    cameraAnchorRef,
  } = params;
  const storeRef = useRef<FlightBufferStore | null>(null);
  if (storeRef.current === null) {
    storeRef.current = new FlightBufferStore();
  }
  const store = storeRef.current;
  const lastFetchedAnchorRef = useRef({ lat: 48, lng: 8 });
  const lastRegionalRefetchMsRef = useRef(0);
  const [demoObservedAtMs, setDemoObservedAtMs] = useState<number | null>(null);
  const [enriched, setEnriched] = useState<FetchFlightsResult | null>(null);
  const hasLoadedOnceRef = useRef(false);
  const isRealMode = dataMode === "real";

  const query = useQuery<FetchFlightsResult>({
    queryKey: ["gx-earth", "live-flights"],
    queryFn: ({ signal }) => {
      const anchor = { lat: cameraAnchorRef.current.lat, lng: cameraAnchorRef.current.lng };
      lastFetchedAnchorRef.current = anchor;
      const stage: "fast" | "full" = hasLoadedOnceRef.current ? "full" : "fast";
      hasLoadedOnceRef.current = true;
      return fetchFlightsSnapshot(anchor, stage, signal);
    },
    enabled: enabled && isRealMode && isOnline,
    refetchInterval: enabled && isRealMode && isOnline ? FLIGHT_POLL_INTERVAL_MS : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    staleTime: FLIGHT_STALE_TIME_MS,
    retry: 1,
  });

  // Progressive Wave 2 follow-up: when Wave 1 returned a fast fallback slice,
  // enrich globally in the background without clearing or flickering existing aircraft.
  const primaryResult = query.data;
  useEffect(() => {
    if (
      !enabled ||
      !isRealMode ||
      !isOnline ||
      primaryResult === undefined ||
      primaryResult.stage !== "fast" ||
      primaryResult.snapshot.provider === "opensky"
    ) {
      return () => {};
    }
    const controller = new AbortController();
    const run = async (): Promise<void> => {
      try {
        const full = await fetchFlightsSnapshot(
          lastFetchedAnchorRef.current,
          "full",
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setEnriched(full);
          store.ingestSnapshot(full.snapshot);
        }
      } catch {
        // Keep the valid fast snapshot if Wave 2 enrichment fails.
      }
    };
    void run();
    return () => {
      controller.abort();
    };
  }, [enabled, isRealMode, isOnline, primaryResult, store]);

  const activeResult =
    enriched !== null &&
    primaryResult !== undefined &&
    enriched.snapshot.observedAtMs >= primaryResult.snapshot.observedAtMs
      ? enriched
      : primaryResult;
  const data = activeResult?.snapshot;

  const isRegionalFallback =
    isRealMode && data?.provider === "adsb-lol" && data.coverage === "regional";
  const refetchFlights = query.refetch;
  useEffect(() => {
    if (!enabled || !isOnline || !isRegionalFallback) {
      return () => {};
    }
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (now - lastRegionalRefetchMsRef.current < REGIONAL_REFETCH_MIN_GAP_MS) {
        return;
      }
      const movedDeg = angularDistanceDeg(lastFetchedAnchorRef.current, cameraAnchorRef.current);
      if (movedDeg >= REGIONAL_REFETCH_MIN_DEG) {
        lastRegionalRefetchMsRef.current = now;
        void refetchFlights();
      }
    }, REGIONAL_REFETCH_CHECK_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [enabled, isOnline, isRegionalFallback, refetchFlights, cameraAnchorRef]);

  useEffect(() => {
    store.clear();
    setEnriched(null);
    hasLoadedOnceRef.current = false;
  }, [dataMode, store]);

  useEffect(() => {
    if (!enabled) {
      store.clear();
      setEnriched(null);
      hasLoadedOnceRef.current = false;
    }
  }, [enabled, store]);

  useEffect(() => {
    if (enabled && isRealMode && primaryResult !== undefined) {
      store.ingestSnapshot(primaryResult.snapshot);
    }
  }, [enabled, isRealMode, primaryResult, store]);

  useEffect(() => {
    if (!enabled || isRealMode) {
      setDemoObservedAtMs(null);
      return () => {};
    }
    const seed = (): void => {
      if (demoCount <= 0) {
        store.clear();
        setDemoObservedAtMs(Date.now());
        return;
      }
      const snap = generateDemoFlightsSnapshot(Date.now(), demoCount);
      store.ingestSnapshot(snap);
      setDemoObservedAtMs(snap.observedAtMs);
    };
    seed();
    const timer = window.setInterval(seed, DEMO_SNAPSHOT_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [enabled, isRealMode, demoCount, store]);

  if (!isRealMode) {
    return {
      enabled,
      dataMode,
      status: enabled ? "demo" : "off",
      provider: enabled ? "demo" : null,
      coverage: enabled ? "global" : null,
      count: enabled ? demoCount : 0,
      generatedCount: enabled ? demoCount : 0,
      totalTracked: enabled ? demoCount : 0,
      observedAtMs: enabled ? demoObservedAtMs : null,
      staleReason: null,
      responseTimeMs: null,
      cacheStatus: enabled ? "DEMO" : "OFF",
      lastError: null,
      store,
    };
  }

  let status: LiveFlightsStatus = "off";
  if (enabled) {
    if (!isOnline && data === undefined) {
      status = "offline";
    } else if (data !== undefined) {
      status = !isOnline || data.freshness === "stale" || query.isError ? "stale" : "live";
    } else if (query.isError) {
      status = "error";
    } else {
      status = "loading";
    }
  }

  const lastError =
    query.error instanceof Error ? query.error.message : data?.staleReason ?? null;

  return {
    enabled,
    dataMode,
    status,
    provider: data?.provider ?? null,
    coverage: data?.coverage ?? null,
    count: enabled ? (data?.flights.length ?? 0) : 0,
    generatedCount: enabled ? (data?.flights.length ?? 0) : 0,
    totalTracked: enabled ? (data?.totalTracked ?? 0) : 0,
    observedAtMs: data?.observedAtMs ?? null,
    staleReason: data?.staleReason ?? null,
    responseTimeMs: activeResult?.responseTimeMs ?? null,
    cacheStatus: enabled ? (activeResult?.cacheStatus ?? "WAIT") : "OFF",
    lastError,
    store,
  };
}
