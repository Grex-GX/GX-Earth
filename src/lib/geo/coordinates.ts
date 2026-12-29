// Reconciled GX EARTH 2.0 coordinate transforms in HoloEarth's Earth-fixed `spin` frame.
// Basis matches src/lib/land-sampling.ts:
//   x = r * cos(lat) * sin(lng) (+90 deg E)
//   y = r * sin(lat)            (+90 deg N)
//   z = r * cos(lat) * cos(lng) (0 deg Prime Meridian)

export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;

export const VESSEL_SHELL_RADIUS = 1.0045;
export const CITY_SHELL_RADIUS = 1.008;
export const EVENT_SHELL_RADIUS = 1.0082;
export const AIRCRAFT_MIN_RADIUS = 1.014;
export const AIRCRAFT_MAX_RADIUS = 1.038;
export const AIRCRAFT_CEILING_M = 14_000;
export const EARTH_OCCLUSION_RADIUS = 0.997;

export type Vec3Tuple = [number, number, number];

export type TangentFrame = {
  position: Vec3Tuple;
  up: Vec3Tuple;
  east: Vec3Tuple;
  north: Vec3Tuple;
};

export function aircraftShellRadius(altitudeM: number | null): number {
  if (altitudeM === null || !Number.isFinite(altitudeM)) {
    return AIRCRAFT_MIN_RADIUS;
  }
  const normalized = Math.max(0, Math.min(1, altitudeM / AIRCRAFT_CEILING_M));
  return AIRCRAFT_MIN_RADIUS + (AIRCRAFT_MAX_RADIUS - AIRCRAFT_MIN_RADIUS) * normalized;
}

export function latLngToLocal(latDeg: number, lngDeg: number, radius = 1): Vec3Tuple {
  const lat = latDeg * DEG_TO_RAD;
  const lng = lngDeg * DEG_TO_RAD;
  const cosLat = Math.cos(lat);
  return [radius * cosLat * Math.sin(lng), radius * Math.sin(lat), radius * cosLat * Math.cos(lng)];
}

export type GeoCoord = {
  latDeg: number;
  lngDeg: number;
  radius: number;
};

export function localToLatLng(x: number, y: number, z: number): GeoCoord {
  const radius = Math.hypot(x, y, z);
  if (radius <= 1e-9) {
    return { latDeg: 0, lngDeg: 0, radius: 0 };
  }
  const clampedY = Math.max(-1, Math.min(1, y / radius));
  return {
    latDeg: Math.asin(clampedY) * RAD_TO_DEG,
    lngDeg: Math.atan2(x, z) * RAD_TO_DEG,
    radius,
  };
}

// Right-handed orthonormal tangent frame on the sphere (east x north = up).
export function latLngToTangentFrame(latDeg: number, lngDeg: number, radius: number): TangentFrame {
  const lat = latDeg * DEG_TO_RAD;
  const lng = lngDeg * DEG_TO_RAD;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const sinLng = Math.sin(lng);
  const cosLng = Math.cos(lng);

  const ux = cosLat * sinLng;
  const uy = sinLat;
  const uz = cosLat * cosLng;

  return {
    position: [ux * radius, uy * radius, uz * radius],
    up: [ux, uy, uz],
    east: [cosLng, 0, -sinLng],
    north: [-sinLat * sinLng, cosLat, -sinLat * cosLng],
  };
}

// Exact cyclic axis permutation from WGS84 ECEF (X=0E, Y=90E, Z=90N) into GX EARTH spin-local.
export function ecefToLocalUnit(xEcef: number, yEcef: number, zEcef: number): Vec3Tuple {
  const len = Math.hypot(xEcef, yEcef, zEcef);
  if (len <= 1e-9) {
    return [0, 0, 1];
  }
  return [yEcef / len, zEcef / len, xEcef / len];
}

// Returns true when the line segment from camLocal to targetLocal intersects
// the origin-centered Earth sphere of radius `earthRadius`.
export function isOccludedByEarthSphere(
  camLocal: readonly [number, number, number],
  targetLocal: readonly [number, number, number],
  earthRadius: number = EARTH_OCCLUSION_RADIUS,
): boolean {
  const cx = camLocal[0];
  const cy = camLocal[1];
  const cz = camLocal[2];
  const dx = targetLocal[0] - cx;
  const dy = targetLocal[1] - cy;
  const dz = targetLocal[2] - cz;
  const lenSq = dx * dx + dy * dy + dz * dz;
  if (lenSq <= 1e-12) {
    return false;
  }
  const t = Math.max(0, Math.min(1, -(cx * dx + cy * dy + cz * dz) / lenSq));
  const px = cx + dx * t;
  const py = cy + dy * t;
  const pz = cz + dz * t;
  return px * px + py * py + pz * pz < earthRadius * earthRadius;
}

// Smooth 0..1 rear-of-Earth visibility factor matching the GLSL rear-pass shader:
// 0 for front-of-Earth or outside-limb space targets, 1 behind Earth's silhouette.
export function computeRearEarthBlend(
  camLocal: readonly [number, number, number],
  targetLocal: readonly [number, number, number],
  earthRadius: number = EARTH_OCCLUSION_RADIUS,
): number {
  const cx = camLocal[0];
  const cy = camLocal[1];
  const cz = camLocal[2];
  const dx = targetLocal[0] - cx;
  const dy = targetLocal[1] - cy;
  const dz = targetLocal[2] - cz;
  const lenSq = dx * dx + dy * dy + dz * dz;
  if (lenSq <= 1e-12) {
    return 0;
  }
  const t = Math.max(0, Math.min(1, -(cx * dx + cy * dy + cz * dz) / lenSq));
  const px = cx + dx * t;
  const py = cy + dy * t;
  const pz = cz + dz * t;
  const closestR = Math.hypot(px, py, pz);
  const edge0 = earthRadius - 0.013;
  const edge1 = earthRadius;
  const u = Math.max(0, Math.min(1, (closestR - edge0) / (edge1 - edge0)));
  const smooth = u * u * (3 - 2 * u);
  return 1 - smooth;
}
