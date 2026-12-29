import { propagateSatellite } from "./orbital-math";
import type { PropagatedSatellite, SatelliteElement, SatellitesSnapshot } from "./types";

const MAX_SATELLITE_CAPACITY = 1536;
const VELOCITY_STEP_MS = 2000;
const VELOCITY_REFRESH_MS = 500;
const OVERLAP_CHECK_INTERVAL_MS = 1000;
const DUPLICATE_POS_SQ = 0.006 * 0.006;
const OVERLAP_PAIR_SQ = 0.018 * 0.018;
const SPATIAL_CELL_SIZE = 0.02;
const SPATIAL_HASH_STRIDE_Y = 2048;
const SPATIAL_HASH_STRIDE_Z = 2048 * 2048;

export type SatelliteRegimeBreakdown = {
  leo: number;
  meo: number;
  geo: number;
  heo: number;
};

// Typed array buffer for real-time 60fps satellite orbital propagation outside React state.
export class SatelliteBufferStore {
  public readonly maxCapacity: number;
  public count = 0;
  public observedAtMs = 0;

  // Live orbital pipeline & 3D collision diagnostics (updated at 1 Hz with zero GC allocations).
  public receivedCount = 0;
  public uniqueIdCount = 0;
  public dockedFilteredCount = 0;
  public colocatedFilteredCount = 0;
  public duplicatePosCount = 0;
  public overlapPairCount = 0;
  public propagationTimeMs = 0;
  public readonly regimeCounts: SatelliteRegimeBreakdown = {
    leo: 0,
    meo: 0,
    geo: 0,
    heo: 0,
  };

  public readonly posX: Float32Array;
  public readonly posY: Float32Array;
  public readonly posZ: Float32Array;
  public readonly velX: Float32Array;
  public readonly velY: Float32Array;
  public readonly velZ: Float32Array;
  public readonly liveLat: Float32Array;
  public readonly liveLng: Float32Array;
  public readonly liveAltKm: Float32Array;
  public readonly liveSpeedKmS: Float32Array;
  public readonly liveRadius: Float32Array;

  private elements: Array<SatelliteElement> = [];
  private readonly byId = new Map<string, number>();
  private readonly spatialBuckets = new Map<number, Array<number>>();
  private readonly bucketPool: Array<Array<number>> = [];
  private lastVelocityMs = -Infinity;
  private lastOverlapCheckMs = -Infinity;

  public constructor(maxCapacity: number = MAX_SATELLITE_CAPACITY) {
    this.maxCapacity = maxCapacity;
    this.posX = new Float32Array(maxCapacity);
    this.posY = new Float32Array(maxCapacity);
    this.posZ = new Float32Array(maxCapacity);
    this.velX = new Float32Array(maxCapacity);
    this.velY = new Float32Array(maxCapacity);
    this.velZ = new Float32Array(maxCapacity);
    this.liveLat = new Float32Array(maxCapacity);
    this.liveLng = new Float32Array(maxCapacity);
    this.liveAltKm = new Float32Array(maxCapacity);
    this.liveSpeedKmS = new Float32Array(maxCapacity);
    this.liveRadius = new Float32Array(maxCapacity);
  }

  public clear(): void {
    this.count = 0;
    this.receivedCount = 0;
    this.uniqueIdCount = 0;
    this.dockedFilteredCount = 0;
    this.colocatedFilteredCount = 0;
    this.duplicatePosCount = 0;
    this.overlapPairCount = 0;
    this.propagationTimeMs = 0;
    this.regimeCounts.leo = 0;
    this.regimeCounts.meo = 0;
    this.regimeCounts.geo = 0;
    this.regimeCounts.heo = 0;
    this.elements = [];
    this.byId.clear();
    this.lastVelocityMs = -Infinity;
    this.lastOverlapCheckMs = -Infinity;
  }

  public ingestSnapshot(snapshot: SatellitesSnapshot, nowMs: number = Date.now()): void {
    const limit = Math.min(snapshot.satellites.length, this.maxCapacity);
    this.elements = snapshot.satellites.slice(0, limit);
    this.count = limit;
    this.observedAtMs = snapshot.observedAtMs;
    this.byId.clear();
    this.regimeCounts.leo = 0;
    this.regimeCounts.meo = 0;
    this.regimeCounts.geo = 0;
    this.regimeCounts.heo = 0;

    for (let i = 0; i < limit; i += 1) {
      const sat = this.elements[i];
      if (sat !== undefined) {
        this.byId.set(sat.noradId, i);
        if (sat.orbitRegime === "LEO") {
          this.regimeCounts.leo += 1;
        } else if (sat.orbitRegime === "MEO") {
          this.regimeCounts.meo += 1;
        } else if (sat.orbitRegime === "GEO") {
          this.regimeCounts.geo += 1;
        } else {
          this.regimeCounts.heo += 1;
        }
      }
    }
    const meta = snapshot.diagnostics;
    this.receivedCount = meta?.receivedCount ?? snapshot.totalTracked;
    this.uniqueIdCount = meta?.uniqueIdCount ?? this.byId.size;
    this.dockedFilteredCount = meta?.dockedFilteredCount ?? 0;
    this.colocatedFilteredCount = meta?.colocatedFilteredCount ?? 0;
    this.lastVelocityMs = -Infinity;
    this.lastOverlapCheckMs = -Infinity;
    this.stepFrame(nowMs);
  }

  private countBucketOverlaps(
    ax: number,
    ay: number,
    az: number,
    neighborKey: number,
  ): readonly [number, number] {
    const bucket = this.spatialBuckets.get(neighborKey);
    if (bucket === undefined) {
      return [0, 0];
    }
    let dup = 0;
    let ov = 0;
    for (let k = 0; k < bucket.length; k += 1) {
      const j = bucket[k];
      if (j === undefined) {
        continue;
      }
      const rx = ax - (this.posX[j] ?? 0);
      const ry = ay - (this.posY[j] ?? 0);
      const rz = az - (this.posZ[j] ?? 0);
      const dSq = rx * rx + ry * ry + rz * rz;
      if (dSq < DUPLICATE_POS_SQ) {
        dup += 1;
      }
      if (dSq < OVERLAP_PAIR_SQ) {
        ov += 1;
      }
    }
    return [dup, ov];
  }

  private updateSpatialOverlapMetrics(): void {
    // Reclaim previous bucket arrays to avoid per-second GC churn at 1,500 satellites.
    for (const bucket of this.spatialBuckets.values()) {
      bucket.length = 0;
      this.bucketPool.push(bucket);
    }
    this.spatialBuckets.clear();

    let dupPos = 0;
    let overlaps = 0;
    const n = this.count;

    for (let i = 0; i < n; i += 1) {
      const ax = this.posX[i] ?? 0;
      const ay = this.posY[i] ?? 0;
      const az = this.posZ[i] ?? 0;
      const cx = Math.floor((ax + 4) / SPATIAL_CELL_SIZE);
      const cy = Math.floor((ay + 4) / SPATIAL_CELL_SIZE);
      const cz = Math.floor((az + 4) / SPATIAL_CELL_SIZE);

      for (let dz = -1; dz <= 1; dz += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const neighborKey =
              cx + dx + (cy + dy) * SPATIAL_HASH_STRIDE_Y + (cz + dz) * SPATIAL_HASH_STRIDE_Z;
            const [d, o] = this.countBucketOverlaps(ax, ay, az, neighborKey);
            dupPos += d;
            overlaps += o;
          }
        }
      }

      const selfKey = cx + cy * SPATIAL_HASH_STRIDE_Y + cz * SPATIAL_HASH_STRIDE_Z;
      let selfBucket = this.spatialBuckets.get(selfKey);
      if (selfBucket === undefined) {
        selfBucket = this.bucketPool.pop() ?? [];
        this.spatialBuckets.set(selfKey, selfBucket);
      }
      selfBucket.push(i);
    }

    this.duplicatePosCount = dupPos;
    this.overlapPairCount = overlaps;
  }

  public stepFrame(nowMs: number): void {
    const tStart = performance.now();
    const updateVelocity = nowMs - this.lastVelocityMs >= VELOCITY_REFRESH_MS;
    if (updateVelocity) {
      this.lastVelocityMs = nowMs;
    }
    for (let i = 0; i < this.count; i += 1) {
      const el = this.elements[i];
      if (el === undefined) {
        continue;
      }
      const p = propagateSatellite(el, nowMs);
      this.posX[i] = p.localX;
      this.posY[i] = p.localY;
      this.posZ[i] = p.localZ;
      if (updateVelocity) {
        const pNext = propagateSatellite(el, nowMs + VELOCITY_STEP_MS);
        const dx = pNext.localX - p.localX;
        const dy = pNext.localY - p.localY;
        const dz = pNext.localZ - p.localZ;
        const len = Math.hypot(dx, dy, dz);
        if (len > 1e-7) {
          this.velX[i] = dx / len;
          this.velY[i] = dy / len;
          this.velZ[i] = dz / len;
        } else {
          this.velX[i] = 0;
          this.velY[i] = 1;
          this.velZ[i] = 0;
        }
      }
      this.liveLat[i] = p.latDeg;
      this.liveLng[i] = p.lngDeg;
      this.liveAltKm[i] = p.altitudeKm;
      this.liveSpeedKmS[i] = p.speedKmS;
      this.liveRadius[i] = p.shellRadius;
    }
    this.propagationTimeMs = Math.round((performance.now() - tStart) * 100) / 100;
    if (nowMs - this.lastOverlapCheckMs >= OVERLAP_CHECK_INTERVAL_MS) {
      this.lastOverlapCheckMs = nowMs;
      this.updateSpatialOverlapMetrics();
    }
  }

  public getIndexById(noradId: string): number {
    return this.byId.get(noradId) ?? -1;
  }

  public getElementAt(index: number): SatelliteElement | null {
    if (index < 0 || index >= this.count) {
      return null;
    }
    return this.elements[index] ?? null;
  }

  public getLocalPositionById(noradId: string): readonly [number, number, number] | null {
    const idx = this.byId.get(noradId);
    if (idx === undefined || idx < 0 || idx >= this.count) {
      return null;
    }
    return [this.posX[idx] ?? 0, this.posY[idx] ?? 0, this.posZ[idx] ?? 0];
  }

  public getLiveById(noradId: string): PropagatedSatellite | null {
    const idx = this.byId.get(noradId);
    if (idx === undefined) {
      return null;
    }
    const element = this.elements[idx];
    if (element === undefined) {
      return null;
    }
    return {
      element,
      latDeg: this.liveLat[idx] ?? 0,
      lngDeg: this.liveLng[idx] ?? 0,
      altitudeKm: this.liveAltKm[idx] ?? 400,
      speedKmS: this.liveSpeedKmS[idx] ?? 7.6,
      shellRadius: this.liveRadius[idx] ?? 1.07,
      localX: this.posX[idx] ?? 0,
      localY: this.posY[idx] ?? 0,
      localZ: this.posZ[idx] ?? 0,
    };
  }
}
