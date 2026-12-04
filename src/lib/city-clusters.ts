import type { CityLightData } from "./city-lights";

// Deterministic 0..1 noise so clusters are identical on every load.
function noise(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43_758.5453;
  return x - Math.floor(x);
}

// Number of satellite lights around a city; grows faster than its weight so metros dominate.
export function clusterSize(weight: number, density: number): number {
  return Math.round(Math.pow(weight, 1.5) * density);
}

// Cities at least this heavy link to nearby peers with lit urban corridors.
const CORRIDOR_WEIGHT = 0.45;
// Max chord distance (unit sphere, ~3°) for two cities to share a corridor.
const CORRIDOR_RANGE = 0.055;

const NEIGHBOUR_CELLS: Array<[number, number, number]> = [-1, 0, 1].flatMap((a) =>
  [-1, 0, 1].flatMap((b): Array<[number, number, number]> => [
    [a, b, -1],
    [a, b, 0],
    [a, b, 1],
  ]),
);

interface Light {
  x: number;
  y: number;
  z: number;
  w: number;
  p: number;
}

function corridorPairs(cities: CityLightData): Array<[number, number]> {
  const cell = CORRIDOR_RANGE;
  const grid = new Map<string, Array<number>>();
  const key = (x: number, y: number, z: number): string =>
    `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  const heavy: Array<number> = [];
  for (let i = 0; i < cities.count; i++) {
    if ((cities.weights[i] ?? 0) >= CORRIDOR_WEIGHT) {
      heavy.push(i);
      const k = key(
        cities.positions[i * 3] ?? 0,
        cities.positions[i * 3 + 1] ?? 0,
        cities.positions[i * 3 + 2] ?? 0,
      );
      const list = grid.get(k) ?? [];
      list.push(i);
      grid.set(k, list);
    }
  }
  const pairs: Array<[number, number]> = [];
  for (const i of heavy) {
    const x = cities.positions[i * 3] ?? 0;
    const y = cities.positions[i * 3 + 1] ?? 0;
    const z = cities.positions[i * 3 + 2] ?? 0;
    const cx = Math.floor(x / cell);
    const cy = Math.floor(y / cell);
    const cz = Math.floor(z / cell);
    const near = NEIGHBOUR_CELLS.flatMap(
      ([a, b, c]) => grid.get(`${cx + a},${cy + b},${cz + c}`) ?? [],
    );
    for (const j of near) {
      const d = Math.hypot(
        x - (cities.positions[j * 3] ?? 0),
        y - (cities.positions[j * 3 + 1] ?? 0),
        z - (cities.positions[j * 3 + 2] ?? 0),
      );
      if (j > i && d < CORRIDOR_RANGE) {
        pairs.push([i, j]);
      }
    }
  }
  return pairs;
}

// Expands each city into a population-weighted metro cluster (dense bright core, sparser dim
// suburbs) and fills urban corridors between nearby large cities, all as individual lights.
export function expandCityClusters(cities: CityLightData, density: number): CityLightData {
  const lights: Array<Light> = [];
  const at = (i: number): [number, number, number] => [
    cities.positions[i * 3] ?? 0,
    cities.positions[i * 3 + 1] ?? 0,
    cities.positions[i * 3 + 2] ?? 0,
  ];
  const push = (x: number, y: number, z: number, r: number, w: number, p: number): void => {
    const len = Math.hypot(x, y, z) / r;
    lights.push({ x: x / len, y: y / len, z: z / len, w, p });
  };
  for (let i = 0; i < cities.count; i++) {
    const w = cities.weights[i] ?? 0;
    const [x, y, z] = at(i);
    const r = Math.hypot(x, y, z);
    const n = clusterSize(w, density);
    const spread = (0.003 + 0.02 * w) * r;
    for (let j = 0; j < n; j++) {
      const s = i * 131 + j * 7.13;
      // Squared noise concentrates lights at the centre and thins them towards the edge.
      const t = Math.pow(noise(s), 1.8);
      const dist = spread * t;
      const ang = noise(s + 3.7) * Math.PI * 2;
      push(
        x + dist * Math.cos(ang) * (noise(s + 1.1) * 1.4 - 0.2),
        y + dist * Math.sin(ang),
        z + dist * Math.cos(ang + 1.3) * (noise(s + 2.3) * 1.4 - 0.2),
        r,
        w * (1 - 0.75 * t) * (0.3 + 0.4 * noise(s + 5.9)),
        noise(s + 8.1),
      );
    }
  }
  for (const [a, b] of corridorPairs(cities)) {
    const [ax, ay, az] = at(a);
    const [bx, by, bz] = at(b);
    const r = Math.hypot(ax, ay, az);
    const w = Math.min(cities.weights[a] ?? 0, cities.weights[b] ?? 0);
    const length = Math.hypot(ax - bx, ay - by, az - bz);
    const n = Math.round(density * 0.08 * w * (length / CORRIDOR_RANGE + 0.3));
    const jitter = 0.004 * r;
    for (let j = 0; j < n; j++) {
      const s = a * 977 + b * 13.1 + j * 3.3;
      const f = noise(s);
      push(
        ax + (bx - ax) * f + (noise(s + 1.7) - 0.5) * jitter,
        ay + (by - ay) * f + (noise(s + 2.9) - 0.5) * jitter,
        az + (bz - az) * f + (noise(s + 4.1) - 0.5) * jitter,
        r,
        w * (0.12 + 0.25 * noise(s + 6.3)),
        noise(s + 7.7),
      );
    }
  }
  const total = cities.count + lights.length;
  const positions = new Float32Array(total * 3);
  const weights = new Float32Array(total);
  const phases = new Float32Array(total);
  positions.set(cities.positions);
  weights.set(cities.weights);
  phases.set(cities.phases);
  lights.forEach((l, idx) => {
    const k = cities.count + idx;
    positions[k * 3] = l.x;
    positions[k * 3 + 1] = l.y;
    positions[k * 3 + 2] = l.z;
    weights[k] = l.w;
    phases[k] = l.p;
  });
  return { positions, weights, phases, count: total };
}
