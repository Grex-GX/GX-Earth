import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { FlightBufferStore } from "./flight-store";
import { decodeFlightsPayload } from "./normalize";
import type {
  FlightCoverage,
  FlightFeedProvider,
  FlightsSnapshot,
} from "./types";

const FLIGHT_POLL_INTERVAL_MS = 15_000;
const FLIGHT_STALE_TIME_MS = 10_000;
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

export type LiveFlightsStatus = "off" | "loading" | "live" | "stale" | "offline" | "error";

export type LiveFlightsController = {
  enabled: boolean;
  status: LiveFlightsStatus;
  provider: FlightFeedProvider | null;
  coverage: FlightCoverage | null;
  count: number;
  totalTracked: number;
  observedAtMs: number | null;
  staleReason: string | null;
  store: FlightBufferStore;
};

async function fetchFlightsSnapshot(
  anchor: { lat: number; lng: number },
  signal: AbortSignal,
): Promise<FlightsSnapshot> {
  const params = new URLSearchParams({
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
  return decoded;
}

export function useLiveFlights(params: {
  enabled: boolean;
  isOnline: boolean;
  cameraAnchorRef: { current: { lat: number; lng: number } };
}): LiveFlightsController {
  const { enabled, isOnline, cameraAnchorRef } = params;
  const storeRef = useRef<FlightBufferStore | null>(null);
  if (storeRef.current === null) {
    storeRef.current = new FlightBufferStore();
  }
  const store = storeRef.current;
  const lastFetchedAnchorRef = useRef({ lat: 48, lng: 8 });
  const lastRegionalRefetchMsRef = useRef(0);

  const query = useQuery<FlightsSnapshot>({
    queryKey: ["gx-earth", "live-flights"],
    queryFn: ({ signal }) => {
      const anchor = { lat: cameraAnchorRef.current.lat, lng: cameraAnchorRef.current.lng };
      lastFetchedAnchorRef.current = anchor;
      return fetchFlightsSnapshot(anchor, signal);
    },
    enabled: enabled && isOnline,
    refetchInterval: enabled && isOnline ? FLIGHT_POLL_INTERVAL_MS : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    staleTime: FLIGHT_STALE_TIME_MS,
    retry: 1,
  });

  // While on adsb.lol regional fallback, refresh sooner when user pans > ~250 nm.
  const isRegionalFallback =
    query.data?.provider === "adsb-lol" && query.data.coverage === "regional";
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
    if (!enabled) {
      store.clear();
    }
  }, [enabled, store]);

  useEffect(() => {
    if (enabled && query.data !== undefined) {
      store.ingestSnapshot(query.data);
    }
  }, [enabled, query.data, store]);

  const data = query.data;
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

  return {
    enabled,
    status,
    provider: data?.provider ?? null,
    coverage: data?.coverage ?? null,
    count: enabled ? (data?.flights.length ?? 0) : 0,
    totalTracked: enabled ? (data?.totalTracked ?? 0) : 0,
    observedAtMs: data?.observedAtMs ?? null,
    staleReason: data?.staleReason ?? null,
    store,
  };
}
