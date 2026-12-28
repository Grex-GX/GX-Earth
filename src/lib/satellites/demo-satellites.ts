import { classifyOrbitRegime } from "./orbital-math";
import type { SatelliteClass, SatelliteElement, SatellitesSnapshot } from "./types";

export const DEMO_SATELLITE_COUNT = 60;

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
  // Approximate mean altitude from Kepler's 3rd law for regime classification.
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

function buildDemoSatellites(): ReadonlyArray<SatelliteElement> {
  // 1. Flagship LEO stations (ISS-like 51.6 deg & Tiangong-like 41.5 deg)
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

  // 2. 18 Sun-Synchronous polar Earth-observation & weather satellites (~97.6 deg, 650-820 km)
  for (let i = 0; i < 18; i += 1) {
    const isWeather = i % 3 === 0;
    const plane = i % 6;
    const slot = Math.floor(i / 6);
    list.push(
      makeElement({
        noradId: `DEMO-91${String(10 + i)}`,
        name: isWeather ? `DEMO-METEO-${String(i + 1)}` : `DEMO-SENTINEL-${String(i + 1)}`,
        satClass: isWeather ? "weather" : "earth-obs",
        meanMotionRevPerDay: isWeather ? 14.21 : 14.58,
        eccentricity: 0.0003,
        inclinationDeg: isWeather ? 98.7 : 97.6,
        raanDeg: (plane * 60 + 15) % 360,
        argPerigeeDeg: 90,
        meanAnomalyDeg: (slot * 120 + plane * 25) % 360,
      }),
    );
  }

  // 3. 18 MEO Navigation constellation (6 planes x 3 sats, ~55 deg, 20,200 km)
  for (let i = 0; i < 18; i += 1) {
    const plane = i % 6;
    const slot = Math.floor(i / 6);
    list.push(
      makeElement({
        noradId: `DEMO-92${String(10 + i)}`,
        name: `DEMO-NAV-${String(plane + 1)}${String(slot + 1)}`,
        satClass: "navigation",
        meanMotionRevPerDay: 2.0056,
        eccentricity: 0.004,
        inclinationDeg: 55.2,
        raanDeg: (plane * 60) % 360,
        argPerigeeDeg: 45,
        meanAnomalyDeg: (slot * 120 + plane * 40) % 360,
      }),
    );
  }

  // 4. 12 Equatorial GEO Communications ring (~35,786 km, 30 deg spacing)
  for (let i = 0; i < 12; i += 1) {
    list.push(
      makeElement({
        noradId: `DEMO-93${String(10 + i)}`,
        name: `DEMO-GEO-${String(i + 1)}`,
        satClass: "comms",
        meanMotionRevPerDay: 1.0027,
        eccentricity: 0.0004,
        inclinationDeg: 0.8 + (i % 3) * 0.4,
        raanDeg: (i * 30) % 360,
        argPerigeeDeg: 0,
        meanAnomalyDeg: (i * 30) % 360,
      }),
    );
  }

  // 5. 10 LEO Science & Communications constellation (~53 deg, 550 km)
  for (let i = 0; i < 10; i += 1) {
    const isScience = i % 2 === 0;
    list.push(
      makeElement({
        noradId: `DEMO-94${String(10 + i)}`,
        name: isScience ? `DEMO-OBS-${String(i + 1)}` : `DEMO-LINK-${String(i + 1)}`,
        satClass: isScience ? "science" : "comms",
        meanMotionRevPerDay: 15.06,
        eccentricity: 0.0006,
        inclinationDeg: 53.2,
        raanDeg: (i * 36 + 10) % 360,
        argPerigeeDeg: 60,
        meanAnomalyDeg: (i * 72 + 15) % 360,
      }),
    );
  }

  return list;
}

const DEMO_CATALOG = buildDemoSatellites();

export function generateDemoSatellitesSnapshot(nowMs: number): SatellitesSnapshot {
  return {
    provider: "demo",
    freshness: "demo",
    observedAtMs: nowMs,
    totalTracked: DEMO_CATALOG.length,
    staleReason: null,
    satellites: [...DEMO_CATALOG],
  };
}
