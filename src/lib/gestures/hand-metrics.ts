// Pure hand geometry from MediaPipe's 21 landmarks (normalized image coordinates).
export type Landmark = { x: number; y: number; z: number };
export type PalmPoint = { x: number; y: number };

const TIPS = [8, 12, 16, 20];
const PALM = [0, 5, 9, 13, 17];

function point(hand: ReadonlyArray<Landmark>, index: number): Landmark {
  return hand[index] ?? { x: 0, y: 0, z: 0 };
}

function distance(a: Landmark, b: Landmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function handScale(hand: ReadonlyArray<Landmark>): number {
  return Math.max(1e-4, distance(point(hand, 0), point(hand, 9)));
}

export function pinchDistance(hand: ReadonlyArray<Landmark>): number {
  return distance(point(hand, 4), point(hand, 8)) / handScale(hand);
}

export function palmCentre(hand: ReadonlyArray<Landmark>): PalmPoint {
  let x = 0;
  let y = 0;
  for (const index of PALM) {
    x += point(hand, index).x;
    y += point(hand, index).y;
  }
  return { x: x / PALM.length, y: y / PALM.length };
}

// Continuous openness: finger spread dominates (fingers together → 0 even when
// straight), extension scales it (curled fingers read as more closed).
export function handOpenness(hand: ReadonlyArray<Landmark>): number {
  const scale = handScale(hand);
  const wrist = point(hand, 0);
  let reach = 0;
  for (const tip of TIPS) {
    reach += distance(point(hand, tip), wrist) / scale;
  }
  reach /= TIPS.length;
  let gap = 0;
  for (let i = 0; i < TIPS.length - 1; i += 1) {
    gap += distance(point(hand, TIPS[i] ?? 0), point(hand, TIPS[i + 1] ?? 0)) / scale;
  }
  gap /= TIPS.length - 1;
  const extension = clamp01((reach - 1.3) / (1.85 - 1.3));
  const spread = clamp01((gap - 0.2) / (0.5 - 0.2));
  return spread * (0.6 + 0.4 * extension);
}
