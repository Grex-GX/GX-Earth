import { classifyOrbitRegime } from "./orbital-math";
import type { SatelliteClass, SatelliteElement, SatellitesSnapshot } from "./types";

export const DEMO_SATELLITE_COUNT = 500;
export const MAX_DEMO_SATELLITES = 1000;

// Base reference epoch for deterministic synthetic Keplerian elements (real-time propagation uses nowMs).
const DEMO_EPOCH_MS = Date.UTC(2026, 0, 1, 0, 0, 0);

function makeElement(params: {
  noradId: string;
  name: string;
  satClass: SatelliteClass;
  meanMotionRevPerDay: number;
  eccentricity: number;
  inclinationDeg: number;
  raanDeg: number;
  argPerigeeDeg: number;
  meanAnomalyDeg: number;
}): SatelliteElement {
  const periodMin = 1440 / params.meanMotionRevPerDay;
  const nRadSec = (params.meanMotionRevPerDay * Math.PI * 2) / 86_400;
  const semiMajorKm = Math.cbrt(398_600.4418 / (nRadSec * nRadSec));
  const altitudeKm = Math.max(200, semiMajorKm - 6378.137);
  return {
    ...params,
    epochMs: DEMO_EPOCH_MS,
    periodMin,
    orbitRegime: classifyOrbitRegime(altitudeKm, params.eccentricity),
  };
}

// Pre-build a stable pool of 1000 geographically balanced LEO/SSO/MEO/GEO orbits so
// adjusting the DEMO quantity slider slices the pool without regenerating existing satellites.
function buildDemoSatellites(total: number): ReadonlyArray<SatelliteElement> {
  const list: Array<SatelliteElement> = [
    makeElement({
      noradId: "DEMO-25544",
      name: "DEMO-ISS (ZARYA)",
      satClass: "station",
      meanMotionRevPerDay: 15.5,
      eccentricity: 0.0007,
      inclinationDeg: 51.64,
      raanDeg: 42,
      argPerigeeDeg: 85,
      meanAnomalyDeg: 20,
    }),
    makeElement({
      noradId: "DEMO-48274",
      name: "DEMO-CSS (TIANGONG)",
      satClass: "station",
      meanMotionRevPerDay: 15.59,
      eccentricity: 0.0005,
      inclinationDeg: 41.47,
      raanDeg: 188,
      argPerigeeDeg: 140,
      meanAnomalyDeg: 210,
    }),
  ];

  // Interleave shell regimes smoothly so even small counts contain LEO, SSO, MEO and GEO.
  for (let i = 0; list.length < total; i += 1) {
    const slotKind = i % 5;
    const idxStr = String(i + 1).padStart(3, "0");
    if (slotKind === 0) {
      const isWeather = i % 10 === 0;
      const plane = (i * 7) % 12;
      list.push(
        makeElement({
          noradId: `DEMO-91${idxStr}`,
          name: isWeather ? `DEMO-METEO-${idxStr}` : `DEMO-SENTINEL-${idxStr}`,
          satClass: isWeather ? "weather" : "earth-obs",
          meanMotionRevPerDay: isWeather ? 14.22 : 14.58 + (i % 5) * 0.08,
          eccentricity: 0.0004,
          inclinationDeg: isWeather ? 98.7 : 97.4 + (i % 3) * 0.4,
          raanDeg: (plane * 30 + ((i * 11) % 30)) % 360,
          argPerigeeDeg: 90,
          meanAnomalyDeg: (((i * 137.508) % 360) + 360) % 360,
        }),
      );
    } else if (slotKind === 1) {
      const plane = i % 6;
      list.push(
        makeElement({
          noradId: `DEMO-92${idxStr}`,
          name: `DEMO-NAV-${idxStr}`,
          satClass: "navigation",
          meanMotionRevPerDay: 2.0056,
          eccentricity: 0.004,
          inclinationDeg: 55.2 + (plane % 2) * 1.1,
          raanDeg: (plane * 60 + ((i * 5) % 15)) % 360,
          argPerigeeDeg: 45,
          meanAnomalyDeg: (((i * 137.508 + plane * 25) % 360) + 360) % 360,
        }),
      );
    } else if (slotKind === 2) {
      list.push(
        makeElement({
          noradId: `DEMO-93${idxStr}`,
          name: `DEMO-GEO-${idxStr}`,
          satClass: "comms",
          meanMotionRevPerDay: 1.0027,
          eccentricity: 0.0004,
          inclinationDeg: 0.4 + (i % 5) * 0.4,
          raanDeg: (((i * 23) % 360) + 360) % 360,
          argPerigeeDeg: 0,
          meanAnomalyDeg: (((i * 137.508) % 360) + 360) % 360,
        }),
      );
    } else if (slotKind === 3) {
      const plane = i % 18;
      list.push(
        makeElement({
          noradId: `DEMO-94${idxStr}`,
          name: `DEMO-LINK-${idxStr}`,
          satClass: "comms",
          meanMotionRevPerDay: 15.06 + (i % 4) * 0.12,
          eccentricity: 0.0006,
          inclinationDeg: 53.2 + (i % 3) * 3.0,
          raanDeg: (plane * 20) % 360,
          argPerigeeDeg: 60,
          meanAnomalyDeg: (((i * 137.508) % 360) + 360) % 360,
        }),
      );
    } else {
      list.push(
        makeElement({
          noradId: `DEMO-95${idxStr}`,
          name: `DEMO-OBS-${idxStr}`,
          satClass: "science",
          meanMotionRevPerDay: 14.8 + (i % 5) * 0.15,
          eccentricity: 0.0012,
          inclinationDeg: 70.0 + (i % 4) * 5.0,
          raanDeg: (((i * 41) % 360) + 360) % 360,
          argPerigeeDeg: 115,
          meanAnomalyDeg: (((i * 137.508) % 360) + 360) % 360,
        }),
      );
    }
  }

  return list;
}

const DEMO_CATALOG = buildDemoSatellites(MAX_DEMO_SATELLITES);

export function generateDemoSatellitesSnapshot(
  nowMs: number,
  requestedCount: number = DEMO_SATELLITE_COUNT,
): SatellitesSnapshot {
  const activeCount = Math.max(0, Math.min(DEMO_CATALOG.length, Math.round(requestedCount)));
  return {
    provider: "demo",
    freshness: "demo",
    observedAtMs: nowMs,
    totalTracked: activeCount,
    staleReason: null,
    satellites: DEMO_CATALOG.slice(0, activeCount),
  };
}
