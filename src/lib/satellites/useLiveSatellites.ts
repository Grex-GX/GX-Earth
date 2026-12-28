import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import type { DataMode } from "@/lib/data-mode";
import { DEMO_SATELLITE_COUNT, generateDemoSatellitesSnapshot } from "./demo-satellites";
import { SatelliteBufferStore } from "./satellite-store";
import { decodeSatellitesPayload } from "./server-gateway";
import type { SatelliteFeedProvider, SatellitesSnapshot } from "./types";

const SATELLITE_STALE_TIME_MS = 30 * 60_000;

export type LiveSatellitesStatus = "off" | "loading" | "live" | "stale" | "offline" | "error" | "demo";

export type LiveSatellitesController = {
  enabled: boolean;
  dataMode: DataMode;
  status: LiveSatellitesStatus;
  provider: SatelliteFeedProvider | null;
  count: number;
  generatedCount: number;
  totalTracked: number;
  observedAtMs: number | null;
  responseTimeMs: number | null;
  cacheStatus: string;
  lastError: string | null;
  store: SatelliteBufferStore;
};

type FetchSatellitesResult = {
  snapshot: SatellitesSnapshot;
  responseTimeMs: number;
  cacheStatus: string;
};

async function fetchSatellitesSnapshot(signal: AbortSignal): Promise<FetchSatellitesResult> {
  const startedMs = performance.now();
  const response = await fetch("/api/satellites", {
    method: "GET",
    headers: { accept: "application/json" },
    signal,
  });
  if (!response.ok) {
    throw new Error(`Satellites HTTP ${String(response.status)}`);
  }
  const decoded = decodeSatellitesPayload(await response.text());
  if (decoded === null) {
    throw new Error("Invalid satellites payload");
  }
  return {
    snapshot: decoded,
    responseTimeMs: Math.round(performance.now() - startedMs),
    cacheStatus: response.headers.get("x-satellites-cache") ?? "UNKNOWN",
  };
}

export function useLiveSatellites(params: {
  enabled: boolean;
  dataMode: DataMode;
  isOnline: boolean;
  demoCount?: number;
}): LiveSatellitesController {
  const { enabled, dataMode, isOnline, demoCount = DEMO_SATELLITE_COUNT } = params;
  const storeRef = useRef<SatelliteBufferStore | null>(null);
  if (storeRef.current === null) {
    storeRef.current = new SatelliteBufferStore();
  }
  const store = storeRef.current;
  const [demoObservedAtMs, setDemoObservedAtMs] = useState<number | null>(null);
  const isRealMode = dataMode === "real";

  const query = useQuery<FetchSatellitesResult>({
    queryKey: ["gx-earth", "live-satellites"],
    queryFn: ({ signal }) => fetchSatellitesSnapshot(signal),
    enabled: enabled && isRealMode && isOnline,
    staleTime: SATELLITE_STALE_TIME_MS,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  const data = query.data?.snapshot;

  useEffect(() => {
    store.clear();
  }, [dataMode, store]);

  useEffect(() => {
    if (!enabled) {
      store.clear();
    }
  }, [enabled, store]);

  useEffect(() => {
    if (enabled && isRealMode && data !== undefined) {
      store.ingestSnapshot(data);
    }
  }, [enabled, isRealMode, data, store]);

  useEffect(() => {
    if (!enabled || isRealMode) {
      setDemoObservedAtMs(null);
      return () => {};
    }
    if (demoCount <= 0) {
      store.clear();
      setDemoObservedAtMs(Date.now());
      return () => {};
    }
    const snap = generateDemoSatellitesSnapshot(Date.now(), demoCount);
    store.ingestSnapshot(snap);
    setDemoObservedAtMs(snap.observedAtMs);
    return () => {};
  }, [enabled, isRealMode, demoCount, store]);

  if (!isRealMode) {
    return {
      enabled,
      dataMode,
      status: enabled ? "demo" : "off",
      provider: enabled ? "demo" : null,
      count: enabled ? demoCount : 0,
      generatedCount: enabled ? demoCount : 0,
      totalTracked: enabled ? demoCount : 0,
      observedAtMs: enabled ? demoObservedAtMs : null,
      responseTimeMs: null,
      cacheStatus: enabled ? "DEMO" : "OFF",
      lastError: null,
      store,
    };
  }

  let status: LiveSatellitesStatus = "off";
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
    count: enabled ? (data?.satellites.length ?? 0) : 0,
    generatedCount: enabled ? (data?.satellites.length ?? 0) : 0,
    totalTracked: enabled ? (data?.totalTracked ?? 0) : 0,
    observedAtMs: data?.observedAtMs ?? null,
    responseTimeMs: query.data?.responseTimeMs ?? null,
    cacheStatus: enabled ? (query.data?.cacheStatus ?? "WAIT") : "OFF",
    lastError,
    store,
  };
}
