export const ROTATION_VELOCITY_EASE = 5.5;

export type RotationDirectionKind = "clockwise" | "counterclockwise";

export type RotationMotionOptions = {
  autoRotate: boolean;
  speedPercent: number;
  direction: RotationDirectionKind;
  paused: boolean;
  interacting: boolean;
  reducedMotion: boolean;
};

// Pure motion rule shared by the renderer and regression tests.
export function automaticRotationDelta(
  delta: number,
  speed: number,
  interacting: boolean,
  reducedMotion: boolean,
): number {
  return interacting || reducedMotion ? 0 : Math.min(delta, 0.05) * speed;
}

// Target angular velocity (rad/s). 100% counterclockwise matches the original +baseSpeed spin.
export function computeTargetRotationVelocity(
  baseSpeed: number,
  options: RotationMotionOptions,
): number {
  if (!options.autoRotate || options.paused || options.interacting || options.reducedMotion) {
    return 0;
  }
  const safePercent = Number.isFinite(options.speedPercent) ? options.speedPercent : 100;
  const clampedPercent = Math.max(0, Math.min(300, safePercent));
  if (clampedPercent <= 0) {
    return 0;
  }
  const sign = options.direction === "clockwise" ? -1 : 1;
  return baseSpeed * (clampedPercent / 100) * sign;
}

// Exponentially eases angular velocity so reversing direction or changing speed feels smooth.
export function stepSmoothRotationVelocity(
  currentVelocity: number,
  targetVelocity: number,
  delta: number,
  instant = false,
): number {
  const dt = Math.max(0, Math.min(delta, 0.05));
  if (instant || dt === 0) {
    return targetVelocity;
  }
  const alpha = 1 - Math.exp(-ROTATION_VELOCITY_EASE * dt);
  const next = currentVelocity + (targetVelocity - currentVelocity) * alpha;
  return Math.abs(next - targetVelocity) < 1e-6 ? targetVelocity : next;
}
