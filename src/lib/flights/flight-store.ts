import {
  aircraftShellRadius,
  DEG_TO_RAD,
  latLngToTangentFrame,
} from "@/lib/geo/coordinates";
import { projectAircraftPosition } from "./dead-reckoning";
import { MAX_WIRE_FLIGHTS } from "./normalize";
import type { AircraftTelemetry, FlightsSnapshot } from "./types";

export const HASH_LAT_BINS = 90;
export const HASH_LNG_BINS = 180;
export const HASH_CELL_COUNT = HASH_LAT_BINS * HASH_LNG_BINS;
const TRAIL_MAX_POINTS = 40;

export type FlightRegionBreakdown = {
  na: number;
  eu: number;
  asia: number;
  me: number;
  sa: number;
  af: number;
  oc: number;
  ocean: number;
};

export function classifyFlightRegion(
  lat: number,
  lng: number,
): keyof FlightRegionBreakdown {
  if (lat >= 35 && lat <= 72 && lng >= -11 && lng <= 40) {
    return "eu";
  }
  if (lat >= 12 && lat <= 42 && lng > 32 && lng <= 63) {
    return "me";
  }
  if (
    (lat >= 12 && lat <= 72 && lng >= -130 && lng <= -52) ||
    (lat >= 54 && lat <= 72 && lng >= -168 && lng < -130)
  ) {
    return "na";
  }
  if (lat >= -58 && lat < 12 && lng >= -84 && lng <= -33) {
    return "sa";
  }
  if (lat >= -36 && lat < 35 && lng >= -19 && lng <= 52) {
    return "af";
  }
  if (
    (lat >= -11 && lat <= 75 && lng > 63 && lng <= 155) ||
    (lat > 42 && lat <= 75 && lng > 40 && lng <= 63)
  ) {
    return "asia";
  }
  if (lat >= -50 && lat < -11 && lng >= 110 && lng <= 180) {
    return "oc";
  }
  return "ocean";
}

export type TrailSample = {
  latDeg: number;
  lngDeg: number;
  altitudeM: number | null;
  atMs: number;
};

const OVERLAP_DIAG_DEG = 0.2;
const OVERLAP_DIAG_LNG_BINS = Math.round(360 / OVERLAP_DIAG_DEG);

// Zero-React-re-render typed storage for live aircraft.
// React only reads metadata for the single selected aircraft; Three.js reads Float32Arrays in useFrame.
export class FlightBufferStore {
  public readonly maxCapacity: number;
  public count = 0;
  public visibleCount = 0;
  public observedAtMs = 0;
  public version = 0;

  // Live pipeline & spatial overlap diagnostics (updated at 1 Hz with zero heap churn).
  public receivedCount = 0;
  public uniqueCount = 0;
  public duplicateCoordCount = 0;
  public microCellFilteredCount = 0;
  public renderedOverlapCount = 0;
  public stepTimeMs = 0;
  public readonly regionCounts: FlightRegionBreakdown = {
    na: 0,
    eu: 0,
    asia: 0,
    me: 0,
    sa: 0,
    af: 0,
    oc: 0,
    ocean: 0,
  };

  // Packed local positions & orthonormal tangent vectors in HoloEarth `spin` space.
  public readonly posX: Float32Array;
  public readonly posY: Float32Array;
  public readonly posZ: Float32Array;
  public readonly rightX: Float32Array;
  public readonly rightY: Float32Array;
  public readonly rightZ: Float32Array;
  public readonly fwdX: Float32Array;
  public readonly fwdY: Float32Array;
  public readonly fwdZ: Float32Array;
  public readonly upX: Float32Array;
  public readonly upY: Float32Array;
  public readonly upZ: Float32Array;
  public readonly liveLat: Float32Array;
  public readonly liveLng: Float32Array;
  public readonly liveRadius: Float32Array;
  public readonly livePitchRad: Float32Array;

  // Preallocated 2 deg x 2 deg spherical hash linked list (zero GC allocations).
  public readonly hashHead: Int32Array;
  public readonly hashNext: Int32Array;

  private flights: Array<AircraftTelemetry> = [];
  private readonly byIcao = new Map<string, number>();
  private readonly trails = new Map<string, Array<TrailSample>>();
  private readonly diagCellSet = new Set<number>();
  private lastHashRebuildMs = 0;

  public constructor(maxCapacity: number = MAX_WIRE_FLIGHTS) {
    this.maxCapacity = maxCapacity;
    this.posX = new Float32Array(maxCapacity);
    this.posY = new Float32Array(maxCapacity);
    this.posZ = new Float32Array(maxCapacity);
    this.rightX = new Float32Array(maxCapacity);
    this.rightY = new Float32Array(maxCapacity);
    this.rightZ = new Float32Array(maxCapacity);
    this.fwdX = new Float32Array(maxCapacity);
    this.fwdY = new Float32Array(maxCapacity);
    this.fwdZ = new Float32Array(maxCapacity);
    this.upX = new Float32Array(maxCapacity);
    this.upY = new Float32Array(maxCapacity);
    this.upZ = new Float32Array(maxCapacity);
    this.liveLat = new Float32Array(maxCapacity);
    this.liveLng = new Float32Array(maxCapacity);
    this.liveRadius = new Float32Array(maxCapacity);
    this.livePitchRad = new Float32Array(maxCapacity);
    this.hashHead = new Int32Array(HASH_CELL_COUNT);
    this.hashHead.fill(-1);
    this.hashNext = new Int32Array(maxCapacity);
    this.hashNext.fill(-1);
  }

  public clear(): void {
    this.count = 0;
    this.visibleCount = 0;
    this.receivedCount = 0;
    this.uniqueCount = 0;
    this.duplicateCoordCount = 0;
    this.microCellFilteredCount = 0;
    this.renderedOverlapCount = 0;
    this.stepTimeMs = 0;
    this.regionCounts.na = 0;
    this.regionCounts.eu = 0;
    this.regionCounts.asia = 0;
    this.regionCounts.me = 0;
    this.regionCounts.sa = 0;
    this.regionCounts.af = 0;
    this.regionCounts.oc = 0;
    this.regionCounts.ocean = 0;
    this.flights = [];
    this.byIcao.clear();
    this.diagCellSet.clear();
    this.hashHead.fill(-1);
    this.version += 1;
  }

  public ingestSnapshot(snapshot: FlightsSnapshot): void {
    const incoming = snapshot.flights;
    const limit = Math.min(incoming.length, this.maxCapacity);
    this.flights = incoming.slice(0, limit);
    this.count = limit;
    this.observedAtMs = snapshot.observedAtMs;
    const meta = snapshot.diagnostics;
    this.receivedCount = meta?.receivedCount ?? snapshot.totalTracked;
    this.uniqueCount = meta?.uniqueCount ?? snapshot.totalTracked;
    this.duplicateCoordCount = meta?.duplicateCoordCount ?? 0;
    this.microCellFilteredCount = meta?.microCellFilteredCount ?? 0;
    this.byIcao.clear();

    const activeIds = new Set<string>();
    for (let i = 0; i < limit; i += 1) {
      const flight = this.flights[i];
      if (flight === undefined) {
        continue;
      }
      this.byIcao.set(flight.icao24, i);
      activeIds.add(flight.icao24);
      const rawVRate = flight.verticalRateMps ?? 0;
      this.livePitchRad[i] = flight.onGround
        ? 0
        : Math.max(-0.22, Math.min(0.22, rawVRate / 18));
      this.appendTrailSample(flight);
    }

    // Prune trails for aircraft no longer in the active snapshot.
    for (const key of this.trails.keys()) {
      if (!activeIds.has(key)) {
        this.trails.delete(key);
      }
    }

    this.stepFrame(Date.now(), limit, true);
    this.version += 1;
  }

  private appendTrailSample(flight: AircraftTelemetry): void {
    let trail = this.trails.get(flight.icao24);
    if (trail === undefined) {
      trail = [];
      this.trails.set(flight.icao24, trail);
    }
    const last = trail.at(-1);
    const moved =
      last === undefined ||
      Math.abs(last.latDeg - flight.lat) > 0.002 ||
      Math.abs(last.lngDeg - flight.lng) > 0.002;
    if (!moved) {
      return;
    }
    trail.push({
      latDeg: flight.lat,
      lngDeg: flight.lng,
      altitudeM: flight.altitudeM,
      atMs: flight.positionTimeMs,
    });
    if (trail.length > TRAIL_MAX_POINTS) {
      trail.shift();
    }
  }

  public stepFrame(nowMs: number, maxVisible: number, forceHash = false): void {
    const tStart = performance.now();
    const activeLimit = Math.min(this.count, Math.max(0, maxVisible));
    this.visibleCount = activeLimit;
    const shouldRebuildHash = forceHash || nowMs - this.lastHashRebuildMs >= 1000;
    if (shouldRebuildHash) {
      this.hashHead.fill(-1);
      this.diagCellSet.clear();
      this.renderedOverlapCount = 0;
      this.regionCounts.na = 0;
      this.regionCounts.eu = 0;
      this.regionCounts.asia = 0;
      this.regionCounts.me = 0;
      this.regionCounts.sa = 0;
      this.regionCounts.af = 0;
      this.regionCounts.oc = 0;
      this.regionCounts.ocean = 0;
      this.lastHashRebuildMs = nowMs;
    }

    for (let i = 0; i < activeLimit; i += 1) {
      const flight = this.flights[i];
      if (flight === undefined) {
        continue;
      }
      const elapsedSec = Math.max(0, (nowMs - flight.positionTimeMs) / 1000);
      const projected = projectAircraftPosition({
        latDeg: flight.lat,
        lngDeg: flight.lng,
        speedMps: flight.speedMps,
        headingDeg: flight.headingDeg,
        elapsedSec,
        onGround: flight.onGround,
      });
      const radius = aircraftShellRadius(flight.altitudeM);
      const frame = latLngToTangentFrame(projected.latDeg, projected.lngDeg, radius);
      const headingRad = (flight.headingDeg ?? 0) * DEG_TO_RAD;
      const cosH = Math.cos(headingRad);
      const sinH = Math.sin(headingRad);

      this.liveLat[i] = projected.latDeg;
      this.liveLng[i] = projected.lngDeg;
      this.liveRadius[i] = radius;

      this.posX[i] = frame.position[0];
      this.posY[i] = frame.position[1];
      this.posZ[i] = frame.position[2];

      this.upX[i] = frame.up[0];
      this.upY[i] = frame.up[1];
      this.upZ[i] = frame.up[2];

      // Forward along true heading; Right perpendicular clockwise (right x forward = +up).
      this.fwdX[i] = frame.north[0] * cosH + frame.east[0] * sinH;
      this.fwdY[i] = frame.north[1] * cosH + frame.east[1] * sinH;
      this.fwdZ[i] = frame.north[2] * cosH + frame.east[2] * sinH;

      this.rightX[i] = frame.east[0] * cosH - frame.north[0] * sinH;
      this.rightY[i] = frame.east[1] * cosH - frame.north[1] * sinH;
      this.rightZ[i] = frame.east[2] * cosH - frame.north[2] * sinH;

      if (shouldRebuildHash) {
        const cell = latLngToHashCell(projected.latDeg, projected.lngDeg);
        this.hashNext[i] = this.hashHead[cell] ?? -1;
        this.hashHead[cell] = i;

        const region = classifyFlightRegion(projected.latDeg, projected.lngDeg);
        this.regionCounts[region] += 1;

        const oLat = Math.floor((projected.latDeg + 90) / OVERLAP_DIAG_DEG);
        const normLng = (((projected.lngDeg + 180) % 360) + 360) % 360;
        const oLng = Math.floor(normLng / OVERLAP_DIAG_DEG);
        const oKey = oLat * OVERLAP_DIAG_LNG_BINS + oLng;
        if (this.diagCellSet.has(oKey)) {
          this.renderedOverlapCount += 1;
        } else {
          this.diagCellSet.add(oKey);
        }
      }
    }
    this.stepTimeMs = Math.round((performance.now() - tStart) * 100) / 100;
  }

  public getFlightAt(index: number): AircraftTelemetry | null {
    if (index < 0 || index >= this.count) {
      return null;
    }
    return this.flights[index] ?? null;
  }

  public getIndexByIcao(icao24: string): number {
    return this.byIcao.get(icao24) ?? -1;
  }

  public getLiveTelemetryByIcao(icao24: string): (AircraftTelemetry & { liveLat: number; liveLng: number; liveRadius: number }) | null {
    const idx = this.byIcao.get(icao24);
    if (idx === undefined) {
      return null;
    }
    const base = this.flights[idx];
    if (base === undefined) {
      return null;
    }
    return {
      ...base,
      liveLat: this.liveLat[idx] ?? base.lat,
      liveLng: this.liveLng[idx] ?? base.lng,
      liveRadius: this.liveRadius[idx] ?? aircraftShellRadius(base.altitudeM),
    };
  }

  public getTrail(icao24: string): ReadonlyArray<TrailSample> {
    return this.trails.get(icao24) ?? [];
  }
}

export function latLngToHashCell(latDeg: number, lngDeg: number): number {
  const latBin = Math.max(0, Math.min(HASH_LAT_BINS - 1, Math.floor((latDeg + 90) / 2)));
  const normalizedLng = (((lngDeg + 180) % 360) + 360) % 360;
  const lngBin = Math.max(0, Math.min(HASH_LNG_BINS - 1, Math.floor(normalizedLng / 2)));
  return latBin * HASH_LNG_BINS + lngBin;
}
