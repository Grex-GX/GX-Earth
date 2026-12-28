import { DEG_TO_RAD, RAD_TO_DEG } from "@/lib/geo/coordinates";

const EARTH_RADIUS_M = 6_371_000;
const METERS_TO_FEET = 3.28084;
const MPS_TO_KNOTS = 1.943844;
const MPS_TO_FPM = 196.8504;

// Aircraft dead-reckoning freezes past 90s stale so markers never drift onto fictional paths.
export const DEAD_RECKON_MAX_STALE_SEC = 90;

export type LatLngPoint = {
  latDeg: number;
  lngDeg: number;
};

export function projectAircraftPosition(params: {
  latDeg: number;
  lngDeg: number;
  speedMps: number | null;
  headingDeg: number | null;
  elapsedSec: number;
  onGround: boolean;
}): LatLngPoint {
  const { latDeg, lngDeg, speedMps, headingDeg, elapsedSec, onGround } = params;
  if (
    onGround ||
    speedMps === null ||
    headingDeg === null ||
    !Number.isFinite(speedMps) ||
    !Number.isFinite(headingDeg) ||
    speedMps < 5 ||
    elapsedSec <= 0
  ) {
    return { latDeg, lngDeg };
  }
  const dt = Math.min(DEAD_RECKON_MAX_STALE_SEC, elapsedSec);
  const angularDist = (speedMps * dt) / EARTH_RADIUS_M;
  if (angularDist <= 1e-9) {
    return { latDeg, lngDeg };
  }

  const lat1 = latDeg * DEG_TO_RAD;
  const lng1 = lngDeg * DEG_TO_RAD;
  const bearing = headingDeg * DEG_TO_RAD;
  const sinLat1 = Math.sin(lat1);
  const cosLat1 = Math.cos(lat1);
  const sinD = Math.sin(angularDist);
  const cosD = Math.cos(angularDist);

  const sinLat2 = Math.max(-1, Math.min(1, sinLat1 * cosD + cosLat1 * sinD * Math.cos(bearing)));
  const lat2 = Math.asin(sinLat2);
  const y = Math.sin(bearing) * sinD * cosLat1;
  const x = cosD - sinLat1 * sinLat2;
  const rawLng2 = lng1 + Math.atan2(y, x);
  const wrappedLng2 = ((rawLng2 + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

  return {
    latDeg: lat2 * RAD_TO_DEG,
    lngDeg: wrappedLng2 * RAD_TO_DEG,
  };
}

export function formatAltitude(altitudeM: number | null, onGround: boolean): string {
  if (onGround) {
    return "GND";
  }
  if (altitudeM === null || !Number.isFinite(altitudeM)) {
    return "—";
  }
  const feet = Math.round((altitudeM * METERS_TO_FEET) / 50) * 50;
  return `${feet.toLocaleString("en-US")} ft`;
}

export function formatSpeed(speedMps: number | null): string {
  if (speedMps === null || !Number.isFinite(speedMps)) {
    return "—";
  }
  return `${String(Math.round(speedMps * MPS_TO_KNOTS))} kt`;
}

export function formatHeading(headingDeg: number | null): string {
  if (headingDeg === null || !Number.isFinite(headingDeg)) {
    return "—";
  }
  const rounded = Math.round(((headingDeg % 360) + 360) % 360) % 360;
  return `${String(rounded).padStart(3, "0")}°`;
}

export function formatVerticalRate(verticalRateMps: number | null): string {
  if (verticalRateMps === null || !Number.isFinite(verticalRateMps)) {
    return "—";
  }
  const fpm = Math.round((verticalRateMps * MPS_TO_FPM) / 50) * 50;
  if (fpm === 0) {
    return "LEVEL";
  }
  const prefix = fpm > 0 ? "+" : "";
  return `${prefix}${fpm.toLocaleString("en-US")} fpm`;
}

export function formatCoordinates(latDeg: number, lngDeg: number): string {
  const latDir = latDeg >= 0 ? "N" : "S";
  const lngDir = lngDeg >= 0 ? "E" : "W";
  return `${Math.abs(latDeg).toFixed(2)}° ${latDir}, ${Math.abs(lngDeg).toFixed(2)}° ${lngDir}`;
}
