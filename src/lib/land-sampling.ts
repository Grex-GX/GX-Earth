// Pure geometry helpers for the holographic Earth. No React or three.js imports.

export type LandMask = { width: number; height: number; data: Uint8Array };

export type SampledPoints = {
  positions: Float32Array;
  random: Float32Array;
  coast: Float32Array;
  count: number;
};

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

// Unit-sphere position for a latitude/longitude in radians. Longitude 0 faces +z, east is +x.
export function latLngToVector(lat: number, lng: number): [number, number, number] {
  const c = Math.cos(lat);
  return [c * Math.sin(lng), Math.sin(lat), c * Math.cos(lng)];
}

// Equirectangular pixel for a latitude/longitude in radians (row 0 is the north pole).
export function latLngToPixel(
  lat: number,
  lng: number,
  width: number,
  height: number,
): [number, number] {
  const u = (lng + Math.PI) / (2 * Math.PI);
  const v = (Math.PI / 2 - lat) / Math.PI;
  const x = Math.min(width - 1, Math.max(0, Math.floor(u * width)));
  const y = Math.min(height - 1, Math.max(0, Math.floor(v * height)));
  return [x, y];
}

export function isLand(mask: LandMask, lat: number, lng: number): boolean {
  const [x, y] = latLngToPixel(lat, lng, mask.width, mask.height);
  return (mask.data[y * mask.width + x] ?? 0) > 127;
}

function isCoast(mask: LandMask, lat: number, lng: number): boolean {
  const step = 1.6 * (Math.PI / mask.height);
  return (
    !isLand(mask, lat + step, lng) ||
    !isLand(mask, lat - step, lng) ||
    !isLand(mask, lat, lng + step) ||
    !isLand(mask, lat, lng - step)
  );
}

// Fibonacci-sphere points, kept where the mask matches `wantLand`, every `keepEvery`-th for oceans.
export function samplePoints(
  mask: LandMask,
  total: number,
  wantLand: boolean,
  radius = 1,
): SampledPoints {
  const positions: Array<number> = [];
  const random: Array<number> = [];
  const coast: Array<number> = [];
  let seed = 7;
  const rand = (): number => {
    seed = (seed * 16_807) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
  for (let i = 0; i < total; i++) {
    const y = 1 - (2 * (i + 0.5)) / total;
    const lat = Math.asin(y);
    const lng = ((i * GOLDEN_ANGLE) % (2 * Math.PI)) - Math.PI;
    if (isLand(mask, lat, lng) !== wantLand) {
      continue;
    }
    const [px, py, pz] = latLngToVector(lat, lng);
    positions.push(px * radius, py * radius, pz * radius);
    random.push(rand());
    coast.push(wantLand && isCoast(mask, lat, lng) ? 1 : 0);
  }
  return {
    positions: new Float32Array(positions),
    random: new Float32Array(random),
    coast: new Float32Array(coast),
    count: random.length,
  };
}
