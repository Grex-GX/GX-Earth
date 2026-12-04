// Pure motion rule shared by the renderer and regression tests.
export function automaticRotationDelta(
  delta: number,
  speed: number,
  interacting: boolean,
  reducedMotion: boolean,
): number {
  return interacting || reducedMotion ? 0 : Math.min(delta, 0.05) * speed;
}
