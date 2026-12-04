// Mutable bridge between the hand tracker (writer) and CameraRig (reader).
// Read per frame through a ref; never React state.
export type GestureInput = {
  enabled: boolean;
  // rad/s; positive turns the globe's surface to the right.
  rotateVelocity: number;
  // rad/s; positive follows an upward hand movement.
  rotateVerticalVelocity: number;
  // -1 (out) .. 1 (in).
  zoomRate: number;
  // Written by CameraRig while mouse/touch input has priority.
  physical: boolean;
};

export function createGestureInput(): GestureInput {
  return {
    enabled: false,
    rotateVelocity: 0,
    rotateVerticalVelocity: 0,
    zoomRate: 0,
    physical: false,
  };
}

export function resetGestureInput(input: GestureInput): void {
  input.enabled = false;
  input.rotateVelocity = 0;
  input.rotateVerticalVelocity = 0;
  input.zoomRate = 0;
}

// Existing zoom limits stay authoritative.
export function nextZoomDistance(
  distance: number,
  zoomRate: number,
  dt: number,
  speed: number,
  min: number,
  max: number,
): number {
  return Math.min(max, Math.max(min, distance * Math.exp(-zoomRate * speed * dt)));
}

export function nextGesturePolarAngle(
  phi: number,
  verticalVelocity: number,
  dt: number,
  min: number,
  max: number,
): number {
  return Math.min(max, Math.max(min, phi + verticalVelocity * dt));
}
