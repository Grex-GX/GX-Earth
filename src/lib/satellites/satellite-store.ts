import { propagateSatellite } from "./orbital-math";
import type { PropagatedSatellite, SatelliteElement, SatellitesSnapshot } from "./types";

const MAX_SATELLITE_CAPACITY = 1024;
const VELOCITY_STEP_MS = 2000;
const VELOCITY_REFRESH_MS = 500;

// Typed array buffer for real-time 60fps satellite orbital propagation outside React state.
export class SatelliteBufferStore {
  public readonly maxCapacity: number;
  public count = 0;
  public observedAtMs = 0;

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
  private lastVelocityMs = -Infinity;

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
    this.elements = [];
    this.byId.clear();
    this.lastVelocityMs = -Infinity;
  }

  public ingestSnapshot(snapshot: SatellitesSnapshot, nowMs: number = Date.now()): void {
    const limit = Math.min(snapshot.satellites.length, this.maxCapacity);
    this.elements = snapshot.satellites.slice(0, limit);
    this.count = limit;
    this.observedAtMs = snapshot.observedAtMs;
    this.byId.clear();
    for (let i = 0; i < limit; i += 1) {
      const sat = this.elements[i];
      if (sat !== undefined) {
        this.byId.set(sat.noradId, i);
      }
    }
    this.lastVelocityMs = -Infinity;
    this.stepFrame(nowMs);
  }

  public stepFrame(nowMs: number): void {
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
