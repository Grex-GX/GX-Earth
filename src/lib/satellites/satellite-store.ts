import { propagateSatellite } from "./orbital-math";
import type { PropagatedSatellite, SatelliteElement, SatellitesSnapshot } from "./types";

const MAX_SATELLITE_CAPACITY = 256;

// Typed array buffer for real-time 60fps satellite orbital propagation outside React state.
export class SatelliteBufferStore {
  public readonly maxCapacity: number;
  public count = 0;
  public observedAtMs = 0;

  public readonly posX: Float32Array;
  public readonly posY: Float32Array;
  public readonly posZ: Float32Array;
  public readonly liveLat: Float32Array;
  public readonly liveLng: Float32Array;
  public readonly liveAltKm: Float32Array;
  public readonly liveSpeedKmS: Float32Array;
  public readonly liveRadius: Float32Array;

  private elements: Array<SatelliteElement> = [];
  private readonly byId = new Map<string, number>();

  public constructor(maxCapacity: number = MAX_SATELLITE_CAPACITY) {
    this.maxCapacity = maxCapacity;
    this.posX = new Float32Array(maxCapacity);
    this.posY = new Float32Array(maxCapacity);
    this.posZ = new Float32Array(maxCapacity);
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
    this.stepFrame(nowMs);
  }

  public stepFrame(nowMs: number): void {
    for (let i = 0; i < this.count; i += 1) {
      const el = this.elements[i];
      if (el === undefined) {
        continue;
      }
      const p = propagateSatellite(el, nowMs);
      this.posX[i] = p.localX;
      this.posY[i] = p.localY;
      this.posZ[i] = p.localZ;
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
