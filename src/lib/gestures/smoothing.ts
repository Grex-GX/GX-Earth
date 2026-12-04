import type { Landmark } from "./hand-metrics";

export type OneEuroFilter = {
  reset: () => void;
  sample: (value: number, nowMs: number) => number;
};

export type HandSmoother = {
  reset: () => void;
  sample: (hand: ReadonlyArray<Landmark>, nowMs: number) => Array<Landmark>;
};

function smoothingAlpha(cutoff: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

// One-Euro filtering: strong jitter rejection when still, little lag when fast.
export function createOneEuroFilter(
  minCutoff: number,
  beta: number,
  derivativeCutoff = 1.5,
): OneEuroFilter {
  let initialized = false;
  let lastTime = 0;
  let raw = 0;
  let value = 0;
  let derivative = 0;

  return {
    reset() {
      initialized = false;
      lastTime = 0;
      raw = 0;
      value = 0;
      derivative = 0;
    },
    sample(next, nowMs) {
      if (!initialized) {
        initialized = true;
        lastTime = nowMs;
        raw = next;
        value = next;
        return next;
      }
      const dt = Math.min(0.1, Math.max(1 / 240, (nowMs - lastTime) / 1000));
      const rawDerivative = (next - raw) / dt;
      const derivativeAlpha = smoothingAlpha(derivativeCutoff, dt);
      derivative += (rawDerivative - derivative) * derivativeAlpha;
      const cutoff = minCutoff + beta * Math.abs(derivative);
      value += (next - value) * smoothingAlpha(cutoff, dt);
      raw = next;
      lastTime = nowMs;
      return value;
    },
  };
}

export function createHandSmoother(minCutoff: number, beta: number): HandSmoother {
  const filters = Array.from({ length: 21 * 3 }, () => createOneEuroFilter(minCutoff, beta));

  return {
    reset() {
      filters.forEach((filter) => {
        filter.reset();
      });
    },
    sample(hand, nowMs) {
      return hand.slice(0, 21).map((landmark, index) => ({
        x: filters[index * 3]?.sample(landmark.x, nowMs) ?? landmark.x,
        y: filters[index * 3 + 1]?.sample(landmark.y, nowMs) ?? landmark.y,
        z: filters[index * 3 + 2]?.sample(landmark.z, nowMs) ?? landmark.z,
      }));
    },
  };
}
