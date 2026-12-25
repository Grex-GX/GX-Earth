// Pure hand geometry from MediaPipe's 21 landmarks (normalized image coordinates).
export type Landmark = { x: number; y: number; z: number };
export type PalmPoint = { x: number; y: number };

const TIPS = [8, 12, 16, 20];
const PALM = [0, 5, 9, 13, 17];
const FINGERS = [
  { mcp: 5, pip: 6, dip: 7, tip: 8 },
  { mcp: 9, pip: 10, dip: 11, tip: 12 },
  { mcp: 13, pip: 14, dip: 15, tip: 16 },
  { mcp: 17, pip: 18, dip: 19, tip: 20 },
];

function point(hand: ReadonlyArray<Landmark>, index: number): Landmark {
  return hand[index] ?? { x: 0, y: 0, z: 0 };
}

function distance(a: Landmark, b: Landmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

// Restores isotropic 1:1 proportions for non-square portrait/landscape camera frames
// while keeping every coordinate inside [0, 1] so edge margins remain valid.
export function normalizeLandmarksAspect(
  landmarks: ReadonlyArray<Landmark>,
  videoWidth: number,
  videoHeight: number,
): Array<Landmark> {
  if (videoWidth <= 0 || videoHeight <= 0 || videoWidth === videoHeight) {
    return landmarks.map((p) => ({ x: p.x, y: p.y, z: p.z }));
  }
  const maxDim = Math.max(videoWidth, videoHeight);
  const sx = videoWidth / maxDim;
  const sy = videoHeight / maxDim;
  return landmarks.map((p) => ({
    x: 0.5 + (p.x - 0.5) * sx,
    y: 0.5 + (p.y - 0.5) * sy,
    z: p.z * sx,
  }));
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

// Absolute normal Z is high for either palm or back-of-hand views and low for
// edge-on/ambiguous views. Handedness therefore does not affect recognition.
export function palmFacing(hand: ReadonlyArray<Landmark>): number {
  const wrist = point(hand, 0);
  const index = point(hand, 5);
  const pinky = point(hand, 17);
  const ax = index.x - wrist.x;
  const ay = index.y - wrist.y;
  const az = index.z - wrist.z;
  const bx = pinky.x - wrist.x;
  const by = pinky.y - wrist.y;
  const bz = pinky.z - wrist.z;
  const nx = ay * bz - az * by;
  const ny = az * bx - ax * bz;
  const nz = ax * by - ay * bx;
  const length = Math.hypot(nx, ny, nz);
  return length < 1e-8 ? 0 : Math.abs(nz) / length;
}

export function fingerExtension(hand: ReadonlyArray<Landmark>, finger: number): number {
  const indices = FINGERS[finger];
  if (indices === undefined) {
    return 0;
  }
  const scale = handScale(hand);
  const wrist = point(hand, 0);
  const mcp = point(hand, indices.mcp);
  const pip = point(hand, indices.pip);
  const dip = point(hand, indices.dip);
  const tip = point(hand, indices.tip);
  const reach = distance(tip, wrist) / scale;
  const chain = distance(mcp, pip) + distance(pip, dip) + distance(dip, tip);
  const straightness = chain < 1e-6 ? 0 : distance(mcp, tip) / chain;
  return clamp01((reach - 1.25) / 0.65) * clamp01((straightness - 0.65) / 0.25);
}

export function extendedFingerCount(hand: ReadonlyArray<Landmark>): number {
  return FINGERS.reduce(
    (count, _, finger) => count + (fingerExtension(hand, finger) >= 0.45 ? 1 : 0),
    0,
  );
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

// Mean fingertip-to-palm-centre distance in hand sizes: low for a fist, middle
// for a C-shaped hand, high for an open hand.
export function fingertipPalmDistance(hand: ReadonlyArray<Landmark>): number {
  const scale = handScale(hand);
  const palm = palmCentre(hand);
  let total = 0;
  for (const tip of TIPS) {
    const p = point(hand, tip);
    total += Math.hypot(p.x - palm.x, p.y - palm.y) / scale;
  }
  return total / TIPS.length;
}
