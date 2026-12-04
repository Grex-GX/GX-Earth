import type { CityLightData } from "./city-lights";

// Deterministic 0..1 noise so clusters are identical on every load.
function noise(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43_758.5453;
  return x - Math.floor(x);
}

// Number of satellite lights around a city; grows with the square of its weight.
export function clusterSize(weight: number, density: number): number {
  return Math.round(weight * weight * density);
}

// Expands each city into a population-weighted cluster of individual lights on the sphere.
export function expandCityClusters(cities: CityLightData, density: number): CityLightData {
  let extra = 0;
  for (let i = 0; i < cities.count; i++) {
    extra += clusterSize(cities.weights[i] ?? 0, density);
  }
  const total = cities.count + extra;
  const positions = new Float32Array(total * 3);
  const weights = new Float32Array(total);
  const phases = new Float32Array(total);
  positions.set(cities.positions);
  weights.set(cities.weights);
  phases.set(cities.phases);
  let k = cities.count;
  for (let i = 0; i < cities.count; i++) {
    const w = cities.weights[i] ?? 0;
    const n = clusterSize(w, density);
    const x = cities.positions[i * 3] ?? 0;
    const y = cities.positions[i * 3 + 1] ?? 0;
    const z = cities.positions[i * 3 + 2] ?? 0;
    const r = Math.hypot(x, y, z);
    const spread = (0.002 + 0.011 * w) * r;
    for (let j = 0; j < n; j++) {
      const s = i * 131 + j * 7.13;
      // Square-root-free falloff keeps satellites concentrated near the core.
      const dist = spread * Math.pow(noise(s), 1.6);
      const ang = noise(s + 3.7) * Math.PI * 2;
      const px = x + dist * Math.cos(ang) * (noise(s + 1.1) * 2 - 1 + 0.5);
      const py = y + dist * Math.sin(ang);
      const pz = z + dist * Math.cos(ang + 1.3) * (noise(s + 2.3) * 2 - 1 + 0.5);
      const len = Math.hypot(px, py, pz) / r;
      positions[k * 3] = px / len;
      positions[k * 3 + 1] = py / len;
      positions[k * 3 + 2] = pz / len;
      weights[k] = w * (0.15 + 0.35 * noise(s + 5.9));
      phases[k] = noise(s + 8.1);
      k++;
    }
  }
  return { positions, weights, phases, count: total };
}
