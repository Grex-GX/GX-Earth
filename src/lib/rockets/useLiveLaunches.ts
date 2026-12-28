import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import type { DataMode } from "@/lib/data-mode";
import { DEMO_LAUNCH_COUNT, generateDemoLaunchesSnapshot } from "./demo-launches";
import { decodeLaunchesPayload } from "./server-gateway";
import type { LaunchFeedProvider, LaunchesSnapshot, RocketLaunchRecord } from "./types";

const LAUNCHES_STALE_TIME_MS = 10 * 60_000;

export type LiveLaunchesStatus = "off" | "loading" | "live" | "stale" | "offline" | "error" | "demo";

export type LiveLaunchesController = {
  enabled: boolean;
  dataMode: DataMode;
  status: LiveLaunchesStatus;
  provider: LaunchFeedProvider | null;
  count: number;
  generatedCount: number;
  observedAtMs: number | null;
  responseTimeMs: number | null;
  cacheStatus: string;
  lastError: string | null;
  launches: ReadonlyArray<RocketLaunchRecord>;
};

type FetchLaunchesResult = {
  snapshot: LaunchesSnapshot;
  responseTimeMs: number;
  cacheStatus: string;
};

async function fetchLaunchesSnapshot(signal: AbortSignal): Promise<FetchLaunchesResult> {
  const startedMs = performance.now();
  const response = await fetch("/api/launches", {
    method: "GET",
    headers: { accept: "application/json" },
    signal,
  });
  if (!response.ok) {
    throw new Error(`Launches HTTP ${String(response.status)}`);
  }
  const decoded = decodeLaunchesPayload(await response.text());
  if (decoded === null) {
    throw new Error("Invalid launches payload");
  }
  return {
    snapshot: decoded,
    responseTimeMs: Math.round(performance.now() - startedMs),
    cacheStatus: response.headers.get("x-launches-cache") ?? "UNKNOWN",
  };
}

export function useLiveLaunches(params: {
  enabled: boolean;
  dataMode: DataMode;
  isOnline: boolean;
  demoCount?: number;
}): LiveLaunchesController {
  const { enabled, dataMode, isOnline, demoCount = DEMO_LAUNCH_COUNT } = params;
  const isRealMode = dataMode === "real";

  const query = useQuery<FetchLaunchesResult>({
    queryKey: ["gx-earth", "live-launches"],
    queryFn: ({ signal }) => fetchLaunchesSnapshot(signal),
    enabled: enabled && isRealMode && isOnline,
    staleTime: LAUNCHES_STALE_TIME_MS,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  const demoSnapshot = useMemo(() => {
    if (!enabled || isRealMode) {
      return null;
    }
    return generateDemoLaunchesSnapshot(Date.now(), demoCount);
  }, [enabled, isRealMode, demoCount]);

  if (!isRealMode) {
    const cnt = demoSnapshot?.launches.length ?? 0;
    return {
      enabled,
      dataMode,
      status: enabled ? "demo" : "off",
      provider: enabled ? "demo" : null,
      count: cnt,
      generatedCount: cnt,
      observedAtMs: demoSnapshot?.observedAtMs ?? null,
      responseTimeMs: null,
      cacheStatus: enabled ? "DEMO" : "OFF",
      lastError: null,
      launches: demoSnapshot?.launches ?? [],
    };
  }

  const data = query.data?.snapshot;
  let status: LiveLaunchesStatus = "off";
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

  const cnt = enabled ? (data?.launches.length ?? 0) : 0;
  const lastError =
    query.error instanceof Error ? query.error.message : data?.staleReason ?? null;

  return {
    enabled,
    dataMode,
    status,
    provider: data?.provider ?? null,
    count: cnt,
    generatedCount: cnt,
    observedAtMs: data?.observedAtMs ?? null,
    responseTimeMs: query.data?.responseTimeMs ?? null,
    cacheStatus: enabled ? (query.data?.cacheStatus ?? "WAIT") : "OFF",
    lastError,
    launches: enabled ? (data?.launches ?? []) : [],
  };
}
