import type { CityLightData } from "./city-lights";

export type MetropolitanFields = {
  positions: Float32Array;
  strengths: Float32Array;
  sizes: Float32Array;
  count: number;
};

interface Cell {
  x: number;
  y: number;
  z: number;
  energy: number;
  radius: number;
}

// Aggregate the existing urban footprint, not arbitrary gradients around capital cities.
export function createMetropolitanFields(
  cities: CityLightData,
  compact: boolean,
): MetropolitanFields {
  const spacing = compact ? 0.007 : 0.005;
  const cells = new Map<string, Cell>();
  for (let i = 0; i < cities.count; i++) {
    const x = cities.positions[i * 3] ?? 0;
    const y = cities.positions[i * 3 + 1] ?? 0;
    const z = cities.positions[i * 3 + 2] ?? 0;
    const weight = cities.weights[i] ?? 0;
    if (weight <= 0 || Math.hypot(x, y, z) === 0) {
      continue;
    }
    const energy = weight * weight;
    const key = `${Math.floor(x / spacing)},${Math.floor(y / spacing)},${Math.floor(z / spacing)}`;
    const cell = cells.get(key) ?? { x: 0, y: 0, z: 0, energy: 0, radius: 0 };
    cell.x += x * energy;
    cell.y += y * energy;
    cell.z += z * energy;
    cell.radius += Math.hypot(x, y, z) * energy;
    cell.energy += energy;
    cells.set(key, cell);
  }
  const positions = new Float32Array(cells.size * 3);
  const strengths = new Float32Array(cells.size);
  const sizes = new Float32Array(cells.size);
  let index = 0;
  for (const cell of cells.values()) {
    const radius = cell.radius / cell.energy;
    const scale = radius / Math.hypot(cell.x, cell.y, cell.z);
    positions[index * 3] = cell.x * scale;
    positions[index * 3 + 1] = cell.y * scale;
    positions[index * 3 + 2] = cell.z * scale;
    // Saturation controls overlapping downtown cells without whitening whole regions.
    strengths[index] = 1 - Math.exp(-cell.energy * (compact ? 0.8 : 0.42));
    sizes[index] = spacing * (5.2 + Math.min(2.5, Math.sqrt(cell.energy) * 0.5));
    index++;
  }
  return { positions, strengths, sizes, count: cells.size };
}
