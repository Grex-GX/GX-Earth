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
