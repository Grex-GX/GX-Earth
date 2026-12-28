import { Matrix4, Raycaster, Vector2, Vector3 } from "three";
import type { PerspectiveCamera } from "three";

import {
  AIRCRAFT_MAX_RADIUS,
  AIRCRAFT_MIN_RADIUS,
  DEG_TO_RAD,
  EARTH_OCCLUSION_RADIUS,
  localToLatLng,
} from "@/lib/geo/coordinates";
import { HASH_LAT_BINS, HASH_LNG_BINS } from "@/lib/flights/flight-store";
import type { FlightBufferStore } from "@/lib/flights/flight-store";
import type { AircraftTelemetry } from "@/lib/flights/types";

export type FlightPickHit = {
  index: number;
  icao24: string;
  flight: AircraftTelemetry;
  distancePx: number;
};

const scratchRaycaster = new Raycaster();
const scratchNdc = new Vector2();
const scratchInvSpin = new Matrix4();
const scratchOrigin = new Vector3();
const scratchDir = new Vector3();

// Intersects ray (origin + t * dir) with origin-centered sphere of given radius.
// Returns nearest positive t, or null when the ray misses.
export function intersectRaySphere(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  radius: number,
): number | null {
  const b = ox * dx + oy * dy + oz * dz;
  const c = ox * ox + oy * oy + oz * oz - radius * radius;
  const disc = b * b - c;
  if (disc < 0) {
    return null;
  }
  const t = -b - Math.sqrt(disc);
  return t > 0 ? t : null;
}

// Analytical O(1) spatial hash picker in HoloEarth `spin`-local space.
// Respects camera.setViewOffset automatically and strictly rejects far-hemisphere entities.
export function pickFlightFromNdc(params: {
  ndcX: number;
  ndcY: number;
  camera: PerspectiveCamera;
  spinMatrixWorld: Matrix4;
  viewportHeightCss: number;
  store: FlightBufferStore;
  thresholdPx: number;
}): FlightPickHit | null {
  const { ndcX, ndcY, camera, spinMatrixWorld, viewportHeightCss, store, thresholdPx } = params;
  if (store.visibleCount <= 0 || viewportHeightCss <= 0) {
    return null;
  }

  scratchNdc.set(ndcX, ndcY);
  scratchRaycaster.setFromCamera(scratchNdc, camera);

  // Transform world ray into spin-local frame (pure rotation -> exact orthogonal inverse).
  scratchInvSpin.copy(spinMatrixWorld).invert();
  scratchOrigin.copy(scratchRaycaster.ray.origin).applyMatrix4(scratchInvSpin);
  scratchDir.copy(scratchRaycaster.ray.direction).transformDirection(scratchInvSpin).normalize();

  const ox = scratchOrigin.x;
  const oy = scratchOrigin.y;
  const oz = scratchOrigin.z;
  const dx = scratchDir.x;
  const dy = scratchDir.y;
  const dz = scratchDir.z;

  const tEarth = intersectRaySphere(ox, oy, oz, dx, dy, dz, EARTH_OCCLUSION_RADIUS);
  const midShell = (AIRCRAFT_MIN_RADIUS + AIRCRAFT_MAX_RADIUS) * 0.5;
  const tShell = intersectRaySphere(ox, oy, oz, dx, dy, dz, midShell);
  if (tShell === null) {
    return null;
  }

  const hitX = ox + dx * tShell;
  const hitY = oy + dy * tShell;
  const hitZ = oz + dz * tShell;
  const { latDeg, lngDeg } = localToLatLng(hitX, hitY, hitZ);

  const halfFovTan = Math.tan(((camera.fov * 0.5) * Math.PI) / 180);
  const pxPerRad = viewportHeightCss / (2 * halfFovTan);
  // Angular radius corresponding to thresholdPx at the shell intersection distance.
  const angularHalfDeg = Math.min(18, Math.max(2.5, ((thresholdPx / pxPerRad) * tShell * 180) / Math.PI * 1.6));
  const latSpanBins = Math.ceil(angularHalfDeg / 2);
  const cosLat = Math.max(0.15, Math.cos(latDeg * DEG_TO_RAD));
  const lngSpanBins = Math.min(45, Math.ceil(angularHalfDeg / (2 * cosLat)));

  const centerLatBin = Math.max(0, Math.min(HASH_LAT_BINS - 1, Math.floor((latDeg + 90) / 2)));
  const normalizedLng = (((lngDeg + 180) % 360) + 360) % 360;
  const centerLngBin = Math.max(0, Math.min(HASH_LNG_BINS - 1, Math.floor(normalizedLng / 2)));

  let bestIndex = -1;
  let bestPx = thresholdPx;

  const minLatBin = Math.max(0, centerLatBin - latSpanBins);
  const maxLatBin = Math.min(HASH_LAT_BINS - 1, centerLatBin + latSpanBins);

  for (let latBin = minLatBin; latBin <= maxLatBin; latBin += 1) {
    for (let dLng = -lngSpanBins; dLng <= lngSpanBins; dLng += 1) {
      const lngBin = ((centerLngBin + dLng) % HASH_LNG_BINS + HASH_LNG_BINS) % HASH_LNG_BINS;
      let idx = store.hashHead[latBin * HASH_LNG_BINS + lngBin] ?? -1;
      while (idx !== -1) {
        const nextIdx = store.hashNext[idx] ?? -1;
        if (idx >= store.visibleCount) {
          idx = nextIdx;
          continue;
        }
        const px = store.posX[idx] ?? 0;
        const py = store.posY[idx] ?? 0;
        const pz = store.posZ[idx] ?? 0;
        const vx = px - ox;
        const vy = py - oy;
        const vz = pz - oz;
        const tProj = vx * dx + vy * dy + vz * dz;
        // Reject behind camera or occluded behind planet horizon.
        if (tProj <= 0 || (tEarth !== null && tProj > tEarth + 0.03)) {
          idx = nextIdx;
          continue;
        }
        const cx = vy * dz - vz * dy;
        const cy = vz * dx - vx * dz;
        const cz = vx * dy - vy * dx;
        const perp = Math.hypot(cx, cy, cz);
        const distPx = (perp / tProj) * pxPerRad;
        if (distPx < bestPx) {
          bestPx = distPx;
          bestIndex = idx;
        }
        idx = nextIdx;
      }
    }
  }

  if (bestIndex < 0) {
    return null;
  }
  const flight = store.getFlightAt(bestIndex);
  if (flight === null) {
    return null;
  }
  return {
    index: bestIndex,
    icao24: flight.icao24,
    flight,
    distancePx: bestPx,
  };
}
