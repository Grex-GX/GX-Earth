import type { DataMode } from "@/lib/data-mode";

export type AircraftRegionSnapshot = {
  na: number;
  eu: number;
  asia: number;
  me: number;
  sa: number;
  af: number;
  oc: number;
  ocean: number;
};

export type SatelliteRegimeSnapshot = {
  leo: number;
  meo: number;
  geo: number;
  heo: number;
};

export type SceneDiagnostics = {
  renderingFps: number | null;
  frameTimeMs: number | null;
  handTrackingFps: number | null;
  handTrackingInferenceMs: number | null;
  handTrackingActive: boolean;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  dpr: number;
  cameraDistance: number;
  cameraLat: number;
  cameraLng: number;
  instancedAircraft: number;
  instancedSatellites: number;
  instancedRockets: number;
  cableSegments: number;
  aircraftMarkerScale: number;
  satelliteMarkerScale: number;
  aircraftReceived: number;
  aircraftUnique: number;
  aircraftDupCoords: number;
  aircraftMicroFiltered: number;
  aircraftOverlaps: number;
  aircraftStepMs: number;
  aircraftRegions: AircraftRegionSnapshot;
  satellitesReceived: number;
  satellitesUniqueIds: number;
  satellitesFiltered: number;
  satellitesDupPositions: number;
  satellitesOverlapPairs: number;
  satellitesPropagationMs: number;
  satelliteRegimes: SatelliteRegimeSnapshot;
};

export type SceneDiagnosticsRef = {
  current: SceneDiagnostics;
};

export function createSceneDiagnostics(): SceneDiagnostics {
  return {
    renderingFps: null,
    frameTimeMs: null,
    handTrackingFps: null,
    handTrackingInferenceMs: null,
    handTrackingActive: false,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    dpr: 1,
    cameraDistance: 3,
    cameraLat: 0,
    cameraLng: 0,
    instancedAircraft: 0,
    instancedSatellites: 0,
    instancedRockets: 0,
    cableSegments: 0,
    aircraftMarkerScale: 1,
    satelliteMarkerScale: 1,
    aircraftReceived: 0,
    aircraftUnique: 0,
    aircraftDupCoords: 0,
    aircraftMicroFiltered: 0,
    aircraftOverlaps: 0,
    aircraftStepMs: 0,
    aircraftRegions: { na: 0, eu: 0, asia: 0, me: 0, sa: 0, af: 0, oc: 0, ocean: 0 },
    satellitesReceived: 0,
    satellitesUniqueIds: 0,
    satellitesFiltered: 0,
    satellitesDupPositions: 0,
    satellitesOverlapPairs: 0,
    satellitesPropagationMs: 0,
    satelliteRegimes: { leo: 0, meo: 0, geo: 0, heo: 0 },
  };
}

export type ProviderLatencySample = {
  enabled: boolean;
  responseTimeMs: number | null;
  observedAtMs: number | null;
};

export function computeNetworkLatencyMs(params: {
  dataMode: DataMode;
  isOnline: boolean;
  providers: ReadonlyArray<ProviderLatencySample>;
}): number | null {
  if (params.dataMode !== "real" || !params.isOnline) {
    return null;
  }
  let bestLatency: number | null = null;
  let bestObservedAt = -1;
  for (const provider of params.providers) {
    if (
      !provider.enabled ||
      provider.responseTimeMs === null ||
      !Number.isFinite(provider.responseTimeMs) ||
      provider.responseTimeMs < 0
    ) {
      continue;
    }
    const observed =
      provider.observedAtMs !== null && Number.isFinite(provider.observedAtMs)
        ? provider.observedAtMs
        : 0;
    if (bestLatency === null || observed >= bestObservedAt) {
      bestLatency = Math.round(provider.responseTimeMs);
      bestObservedAt = observed;
    }
  }
  return bestLatency;
}

export function formatMetricFps(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "N/A";
  }
  return `${String(Math.round(value))} FPS`;
}

export function formatMetricLatencyMs(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "N/A";
  }
  return `${String(Math.round(value))} ms`;
}

export type MemoryUsageSnapshot = {
  usedMb: number;
  limitMb: number;
};

interface PerformanceMemoryInfo {
  readonly usedJSHeapSize: number;
  readonly jsHeapSizeLimit: number;
}

function hasPerformanceMemory(perf: Performance): perf is Performance & { memory: PerformanceMemoryInfo } {
  if (!("memory" in perf)) {
    return false;
  }
  const candidate = perf.memory;
  return (
    typeof candidate === "object" &&
    candidate !== null &&
    "usedJSHeapSize" in candidate &&
    "jsHeapSizeLimit" in candidate &&
    typeof candidate.usedJSHeapSize === "number" &&
    typeof candidate.jsHeapSizeLimit === "number"
  );
}

export function readMemoryUsageMb(): MemoryUsageSnapshot | null {
  if (!("performance" in globalThis)) {
    return null;
  }
  if (!hasPerformanceMemory(globalThis.performance)) {
    return null;
  }
  const mb = 1024 * 1024;
  return {
    usedMb: Math.round((globalThis.performance.memory.usedJSHeapSize / mb) * 10) / 10,
    limitMb: Math.round(globalThis.performance.memory.jsHeapSizeLimit / mb),
  };
}
