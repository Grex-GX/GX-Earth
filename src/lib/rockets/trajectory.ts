import { DEG_TO_RAD, latLngToLocal, RAD_TO_DEG } from "@/lib/geo/coordinates";
import type { Vec3Tuple } from "@/lib/geo/coordinates";
import { satelliteShellRadius } from "@/lib/satellites/orbital-math";
import type { RocketLaunchRecord } from "./types";

const EARTH_RADIUS_KM = 6371;
const ASCENT_DURATION_SEC = 540;
const ASCENT_DOWNRANGE_KM = 2100;
const PAD_SURFACE_RADIUS = 1.0035;

export type RocketFlightState = {
  progress: number;
  missionSec: number;
  latDeg: number;
  lngDeg: number;
  altitudeKm: number;
  velocityKmS: number;
  stageLabel: string;
  localPosition: Vec3Tuple;
  isInFlight: boolean;
};

type GeoPair = {
  latDeg: number;
  lngDeg: number;
};

function stepGreatCircle(latDeg: number, lngDeg: number, azimuthDeg: number, distanceKm: number): GeoPair {
  const angularDist = distanceKm / EARTH_RADIUS_KM;
  if (angularDist <= 1e-7) {
    return { latDeg, lngDeg };
  }
  const lat1 = latDeg * DEG_TO_RAD;
  const lng1 = lngDeg * DEG_TO_RAD;
  const brng = azimuthDeg * DEG_TO_RAD;
  const sinLat1 = Math.sin(lat1);
  const cosLat1 = Math.cos(lat1);
  const sinD = Math.sin(angularDist);
  const cosD = Math.cos(angularDist);

  const sinLat2 = Math.max(-1, Math.min(1, sinLat1 * cosD + cosLat1 * sinD * Math.cos(brng)));
  const lat2 = Math.asin(sinLat2);
  const y = Math.sin(brng) * sinD * cosLat1;
  const x = cosD - sinLat1 * sinLat2;
  const rawLng2 = lng1 + Math.atan2(y, x);
  const wrappedLng2 = ((rawLng2 + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return {
    latDeg: lat2 * RAD_TO_DEG,
    lngDeg: wrappedLng2 * RAD_TO_DEG,
  };
}

function classifyStage(progress: number): string {
  if (progress <= 0.02) {
    return "PAD HOLD";
  }
  if (progress < 0.16) {
    return "MAX-Q ASCENT";
  }
  if (progress < 0.34) {
    return "MECO / STAGE SEP";
  }
  if (progress < 0.85) {
    return "STAGE 2 BURN";
  }
  return "SECO / ORBIT INSERT";
}

export type LaunchPoint = {
  latDeg: number;
  lngDeg: number;
  altitudeKm: number;
  shellRadius: number;
  localPosition: Vec3Tuple;
};

export function evaluateLaunchPoint(launch: RocketLaunchRecord, fraction: number): LaunchPoint {
  const t = Math.max(0, Math.min(1, fraction));
  // Gravity turn profile: vertical lift early, downrange acceleration later.
  const downrangeKm = ASCENT_DOWNRANGE_KM * (t * t * (0.35 + 0.65 * t));
  const targetApexKm = Math.min(800, Math.max(200, launch.apexKm));
  const altitudeKm = targetApexKm * (1 - (1 - t) * (1 - t));
  const maxRadius = Math.min(1.11, satelliteShellRadius(targetApexKm));
  const shellRadius = PAD_SURFACE_RADIUS + (maxRadius - PAD_SURFACE_RADIUS) * (1 - (1 - t) * (1 - t));
  const geo = stepGreatCircle(launch.padLat, launch.padLng, launch.azimuthDeg, downrangeKm);
  return {
    latDeg: geo.latDeg,
    lngDeg: geo.lngDeg,
    altitudeKm,
    shellRadius,
    localPosition: latLngToLocal(geo.latDeg, geo.lngDeg, shellRadius),
  };
}

export function computeRocketFlightState(launch: RocketLaunchRecord, nowMs: number): RocketFlightState {
  let progress: number;
  let missionSec: number;
  let isInFlight: boolean;

  if (launch.eventKind === "simulated") {
    const cycleTotal = ASCENT_DURATION_SEC + 60;
    const phase = ((nowMs / 1000 + launch.cycleOffsetSec) % cycleTotal + cycleTotal) % cycleTotal;
    if (phase <= ASCENT_DURATION_SEC) {
      missionSec = phase;
      progress = phase / ASCENT_DURATION_SEC;
      isInFlight = true;
    } else {
      missionSec = 0;
      progress = 0;
      isInFlight = false;
    }
  } else if (launch.eventKind === "active") {
    const elapsed = Math.max(0, (nowMs - launch.netMs) / 1000);
    missionSec = Math.min(ASCENT_DURATION_SEC, elapsed);
    progress = missionSec / ASCENT_DURATION_SEC;
    isInFlight = true;
  } else if (launch.eventKind === "historical") {
    missionSec = ASCENT_DURATION_SEC;
    progress = 1;
    isInFlight = false;
  } else {
    missionSec = Math.round((nowMs - launch.netMs) / 1000);
    progress = 0;
    isInFlight = false;
  }

  const pt = evaluateLaunchPoint(launch, progress);
  const velocityKmS = isInFlight ? 0.12 + 7.58 * (progress ** 1.25) : progress >= 1 ? 7.66 : 0;

  return {
    progress,
    missionSec,
    latDeg: pt.latDeg,
    lngDeg: pt.lngDeg,
    altitudeKm: pt.altitudeKm,
    velocityKmS,
    stageLabel:
      launch.eventKind === "upcoming"
        ? "PRE-LAUNCH"
        : launch.eventKind === "historical"
          ? "MISSION COMPLETE"
          : classifyStage(progress),
    localPosition: pt.localPosition,
    isInFlight,
  };
}

export function sampleLaunchTrajectory(
  launch: RocketLaunchRecord,
  segments = 28,
): Array<Vec3Tuple> {
  const pts: Array<Vec3Tuple> = [];
  for (let i = 0; i <= segments; i += 1) {
    const pt = evaluateLaunchPoint(launch, i / segments);
    pts.push(pt.localPosition);
  }
  return pts;
}

// Unit 3D ascent tangent vector along the gravity turn (vertical at liftoff, pitching downrange).
export function computeRocketTangent(launch: RocketLaunchRecord, progress: number): Vec3Tuple {
  const t0 = Math.max(0, Math.min(0.985, progress));
  const t1 = Math.min(1, t0 + 0.015);
  const p0 = evaluateLaunchPoint(launch, t0).localPosition;
  const p1 = evaluateLaunchPoint(launch, t1).localPosition;
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const dz = p1[2] - p0[2];
  const len = Math.hypot(dx, dy, dz);
  if (len <= 1e-6) {
    const r = Math.hypot(p0[0], p0[1], p0[2]) || 1;
    return [p0[0] / r, p0[1] / r, p0[2] / r];
  }
  return [dx / len, dy / len, dz / len];
}
