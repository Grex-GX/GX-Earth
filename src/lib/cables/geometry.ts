import { DEG_TO_RAD, latLngToLocal } from "@/lib/geo/coordinates";
import type { Vec3Tuple } from "@/lib/geo/coordinates";
import type { CableWaypoint, SubmarineCableRecord } from "./types";

// Positioned just above holographic ocean floor (1.000) and below CityLights (1.008) & Aircraft (1.010+).
export const CABLE_SHELL_RADIUS = 1.0032;

const MAX_LEG_RAD = 3.5 * DEG_TO_RAD;

function slerpUnitVec(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const omega = Math.acos(dot);
  if (omega < 1e-6) {
    return a;
  }
  const sinOmega = Math.sin(omega);
  const w0 = Math.sin((1 - t) * omega) / sinOmega;
  const w1 = Math.sin(t * omega) / sinOmega;
  const x = w0 * a[0] + w1 * b[0];
  const y = w0 * a[1] + w1 * b[1];
  const z = w0 * a[2] + w1 * b[2];
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

export function densifyCableSegment(
  waypoints: ReadonlyArray<CableWaypoint>,
  radius: number = CABLE_SHELL_RADIUS,
): Array<Vec3Tuple> {
  if (waypoints.length < 2) {
    return [];
  }
  const out: Array<Vec3Tuple> = [];
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const startWp = waypoints[i];
    const endWp = waypoints[i + 1];
    if (startWp === undefined || endWp === undefined) {
      continue;
    }
    const u0 = latLngToLocal(startWp[0], startWp[1], 1);
    const u1 = latLngToLocal(endWp[0], endWp[1], 1);
    const dot = Math.max(-1, Math.min(1, u0[0] * u1[0] + u0[1] * u1[1] + u0[2] * u1[2]));
    const omega = Math.acos(dot);
    const steps = Math.max(1, Math.ceil(omega / MAX_LEG_RAD));
    const startStep = i === 0 ? 0 : 1;
    for (let s = startStep; s <= steps; s += 1) {
      const unit = slerpUnitVec(u0, u1, s / steps);
      out.push([unit[0] * radius, unit[1] * radius, unit[2] * radius]);
    }
  }
  return out;
}

export type BuiltCablePolylines = {
  cable: SubmarineCableRecord;
  polylines: Array<Array<Vec3Tuple>>;
  midpoint: Vec3Tuple;
};

export function buildAllCablePolylines(
  cables: ReadonlyArray<SubmarineCableRecord>,
): Array<BuiltCablePolylines> {
  const result: Array<BuiltCablePolylines> = [];
  for (let i = 0; i < cables.length; i += 1) {
    const cable = cables[i];
    if (cable === undefined) {
      continue;
    }
    const polylines: Array<Array<Vec3Tuple>> = [];
    for (let s = 0; s < cable.segments.length; s += 1) {
      const seg = cable.segments[s];
      if (seg === undefined) {
        continue;
      }
      const dense = densifyCableSegment(seg);
      if (dense.length >= 2) {
        polylines.push(dense);
      }
    }
    const primary = polylines[0];
    if (primary === undefined || primary.length < 2) {
      continue;
    }
    const mid = primary[Math.floor(primary.length / 2)] ?? primary[0];
    if (mid === undefined) {
      continue;
    }
    result.push({ cable, polylines, midpoint: mid });
  }
  return result;
}
