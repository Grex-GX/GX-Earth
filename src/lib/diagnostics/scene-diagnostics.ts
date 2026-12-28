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
  fps: number;
  frameTimeMs: number;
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
    fps: 0,
    frameTimeMs: 0,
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
