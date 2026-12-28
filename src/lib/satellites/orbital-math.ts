import {
  DEG_TO_RAD,
  ecefToLocalUnit,
  RAD_TO_DEG,
} from "@/lib/geo/coordinates";
import type { Vec3Tuple } from "@/lib/geo/coordinates";
import type {
  PropagatedSatellite,
  SatelliteElement,
  SatelliteOrbitRegime,
} from "./types";

const EARTH_MU_KM3_S2 = 398_600.4418;
const EARTH_RADIUS_KM = 6378.137;
const J2 = 1.08262668e-3;
const TWO_PI = Math.PI * 2;
const SECONDS_PER_DAY = 86_400;

export const SATELLITE_MIN_RADIUS = 1.055;
export const SATELLITE_MAX_RADIUS = 1.34;

export function classifyOrbitRegime(altitudeKm: number, eccentricity: number): SatelliteOrbitRegime {
  if (eccentricity >= 0.25) {
    return "HEO";
  }
  if (altitudeKm < 2000) {
    return "LEO";
  }
  if (altitudeKm < 32_000) {
    return "MEO";
  }
  return "GEO";
}

// Smooth logarithmic altitude mapping so LEO (~420 km), MEO (~20,200 km) and GEO (~35,786 km)
// separate cleanly above aircraft [1.010..1.024] while staying inside GX EARTH's camera frustum.
export function satelliteShellRadius(altitudeKm: number): number {
  const clamped = Math.max(180, Math.min(45_000, altitudeKm));
  const norm = Math.log1p(clamped / 400) / Math.log1p(45_000 / 400);
  return SATELLITE_MIN_RADIUS + (SATELLITE_MAX_RADIUS - SATELLITE_MIN_RADIUS) * norm;
}

// Greenwich Mean Sidereal Time in radians (IAU 1982 approximation, <0.002 deg error for modern epochs).
export function gmstRadians(timeMs: number): number {
  const jd = timeMs / 86_400_000 + 2_440_587.5;
  const d = jd - 2_451_545.0;
  const deg = 280.46061837 + 360.98564736629 * d;
  return (((deg % 360) + 360) % 360) * DEG_TO_RAD;
}

function solveKepler(meanAnomalyRad: number, eccentricity: number): number {
  let E = meanAnomalyRad;
  for (let i = 0; i < 6; i += 1) {
    const f = E - eccentricity * Math.sin(E) - meanAnomalyRad;
    const fp = 1 - eccentricity * Math.cos(E);
    const step = fp === 0 ? 0 : f / fp;
    E -= step;
    if (Math.abs(step) < 1e-7) {
      break;
    }
  }
  return E;
}

export function propagateSatellite(element: SatelliteElement, nowMs: number): PropagatedSatellite {
  const nRadSec = (element.meanMotionRevPerDay * TWO_PI) / SECONDS_PER_DAY;
  const semiMajorKm = Math.cbrt(EARTH_MU_KM3_S2 / (nRadSec * nRadSec));
  const ecc = Math.max(0, Math.min(0.92, element.eccentricity));
  const inc = element.inclinationDeg * DEG_TO_RAD;
  const dtSec = (nowMs - element.epochMs) / 1000;

  // J2 first-order secular nodal regression & apsidal precession for coherent LEO/SSO tracks.
  const oneMinusE2 = Math.max(0.05, 1 - ecc * ecc);
  const pKm = semiMajorKm * oneMinusE2;
  const j2Factor = -1.5 * J2 * nRadSec * ((EARTH_RADIUS_KM / pKm) ** 2);
  const raanDot = j2Factor * Math.cos(inc);
  const argpDot = -0.5 * j2Factor * (5 * Math.cos(inc) * Math.cos(inc) - 1);

  const raan = element.raanDeg * DEG_TO_RAD + raanDot * dtSec;
  const argp = element.argPerigeeDeg * DEG_TO_RAD + argpDot * dtSec;
  const meanAnomaly = (((element.meanAnomalyDeg * DEG_TO_RAD + nRadSec * dtSec) % TWO_PI) + TWO_PI) % TWO_PI;

  const E = solveKepler(meanAnomaly, ecc);
  const cosE = Math.cos(E);
  const sinE = Math.sin(E);
  const sqrtOneMinusE2 = Math.sqrt(oneMinusE2);

  // Perifocal coordinates (km)
  const rKm = Math.max(EARTH_RADIUS_KM + 120, semiMajorKm * (1 - ecc * cosE));
  const xOrb = semiMajorKm * (cosE - ecc);
  const yOrb = semiMajorKm * sqrtOneMinusE2 * sinE;

  // Perifocal -> ECI rotation
  const cosO = Math.cos(raan);
  const sinO = Math.sin(raan);
  const cosI = Math.cos(inc);
  const sinI = Math.sin(inc);
  const cosW = Math.cos(argp);
  const sinW = Math.sin(argp);

  const r11 = cosO * cosW - sinO * sinW * cosI;
  const r12 = -cosO * sinW - sinO * cosW * cosI;
  const r21 = sinO * cosW + cosO * sinW * cosI;
  const r22 = -sinO * sinW + cosO * cosW * cosI;
  const r31 = sinW * sinI;
  const r32 = cosW * sinI;

  const eciX = r11 * xOrb + r12 * yOrb;
  const eciY = r21 * xOrb + r22 * yOrb;
  const eciZ = r31 * xOrb + r32 * yOrb;

  // ECI -> ECEF rotation by GMST
  const gmst = gmstRadians(nowMs);
  const cosG = Math.cos(gmst);
  const sinG = Math.sin(gmst);
  const ecefX = cosG * eciX + sinG * eciY;
  const ecefY = -sinG * eciX + cosG * eciY;
  const ecefZ = eciZ;

  const altitudeKm = Math.max(120, rKm - EARTH_RADIUS_KM);
  const speedKmS = Math.sqrt(Math.max(0.1, EARTH_MU_KM3_S2 * (2 / rKm - 1 / semiMajorKm)));
  const shellRadius = satelliteShellRadius(altitudeKm);

  const unitLocal = ecefToLocalUnit(ecefX, ecefY, ecefZ);
  const latDeg = Math.asin(Math.max(-1, Math.min(1, ecefZ / rKm))) * RAD_TO_DEG;
  const lngDeg = Math.atan2(ecefY, ecefX) * RAD_TO_DEG;

  return {
    element,
    latDeg,
    lngDeg,
    altitudeKm,
    speedKmS,
    shellRadius,
    localX: unitLocal[0] * shellRadius,
    localY: unitLocal[1] * shellRadius,
    localZ: unitLocal[2] * shellRadius,
  };
}

// Samples one full orbital period around `nowMs` in Earth-fixed spin-local coordinates.
export function sampleSatelliteOrbitPoints(
  element: SatelliteElement,
  nowMs: number,
  segments = 96,
): Array<Vec3Tuple> {
  const periodMs = Math.max(60_000, element.periodMin * 60_000);
  const halfSpan = periodMs * 0.5;
  const points: Array<Vec3Tuple> = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = nowMs - halfSpan + (i / segments) * periodMs;
    const state = propagateSatellite(element, t);
    points.push([state.localX, state.localY, state.localZ]);
  }
  return points;
}
