import type { Landmark } from "@/lib/gestures/hand-metrics";

// Builds a 21-landmark hand. extension 0 (curled) → 1 (straight); spread is the
// fan angle between fingers in radians (negative converges the tips).
export function syntheticHand({
  x = 0.5,
  extension = 1,
  spread = 0.25,
  pinch = false,
}: {
  x?: number;
  extension?: number;
  spread?: number;
  pinch?: boolean;
}): Array<Landmark> {
  const s = 0.1;
  const wy = 0.8;
  const hand: Array<Landmark> = Array.from({ length: 21 }, () => ({ x, y: wy, z: 0 }));
  const offsets = [-0.28, -0.09, 0.09, 0.27];
  offsets.forEach((offset, i) => {
    const base = 5 + i * 4;
    const mcp = { x: x + offset * s, y: wy - s, z: 0 };
    const angle = spread * (i - 1.5);
    const length = (0.3 + 0.7 * extension) * s;
    for (let j = 0; j < 4; j += 1) {
      const t = (j / 3) * length;
      hand[base + j] = { x: mcp.x + Math.sin(angle) * t, y: mcp.y - Math.cos(angle) * t, z: 0 };
    }
  });
  const indexTip = hand[8] ?? { x, y: wy, z: 0 };
  const thumbTip = pinch
    ? { x: indexTip.x - 0.01, y: indexTip.y + 0.01, z: 0 }
    : { x: x - 0.9 * s, y: wy - 0.6 * s, z: 0 };
  for (let j = 1; j <= 4; j += 1) {
    const t = j / 4;
    hand[j] = { x: x + (thumbTip.x - x) * t, y: wy + (thumbTip.y - wy) * t, z: 0 };
  }
  return hand;
}
