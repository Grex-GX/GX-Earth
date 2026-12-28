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
  observedAtMs: number | null;
  store: SatelliteBufferStore;
};

async function fetchSatellitesSnapshot(signal: AbortSignal): Promise<SatellitesSnapshot> {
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
  return decoded;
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

  const query = useQuery<SatellitesSnapshot>({
    queryKey: ["gx-earth", "live-satellites"],
    queryFn: ({ signal }) => fetchSatellitesSnapshot(signal),
    enabled: enabled && isRealMode && isOnline,
    staleTime: SATELLITE_STALE_TIME_MS,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  useEffect(() => {
    store.clear();
  }, [dataMode, store]);

  useEffect(() => {
    if (!enabled) {
      store.clear();
    }
  }, [enabled, store]);

  useEffect(() => {
    if (enabled && isRealMode && query.data !== undefined) {
      store.ingestSnapshot(query.data);
    }
  }, [enabled, isRealMode, query.data, store]);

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
      observedAtMs: enabled ? demoObservedAtMs : null,
      store,
    };
  }

  const data = query.data;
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

  return {
    enabled,
    dataMode,
    status,
    provider: data?.provider ?? null,
    count: enabled ? (data?.satellites.length ?? 0) : 0,
    observedAtMs: data?.observedAtMs ?? null,
    store,
  };
}
