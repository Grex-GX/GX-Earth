// Named constants for the Earth experience. Tune feel and framing here.

export type ExperienceMode = "landing" | "exploring";
export type ViewportKind = "desktop" | "mobile-portrait" | "mobile-landscape";
export type SpaceTheme = "galactic" | "classic";

export const DEFAULT_SPACE_THEME: SpaceTheme = "galactic";
export const APP_VERSION = "v0.9.13";

export const EARTH_RADIUS = 1;
export const CAMERA_FOV = 45;
export const CAMERA_NEAR = 0.02;
export const CAMERA_FAR = 500;

// Fraction of the shorter screen side the Earth's diameter should cover.
export const LANDING_FILL = 0.52;
export const LANDING_FILL_PORTRAIT = 0.82;
export const LANDING_FILL_LANDSCAPE = 0.76;
export const EXPLORE_FILL_DESKTOP = 0.86;
export const EXPLORE_FILL_PORTRAIT = 0.86;
export const EXPLORE_FILL_LANDSCAPE = 0.9;

// Screen-space shift of the Earth (fraction of width / height).
// Landing shifts Earth slightly downward on desktop/portrait so the hero title sits in clear space.
export const LANDING_SHIFT_Y_DESKTOP = -0.075;
export const LANDING_SHIFT_Y_PORTRAIT = -0.045;
export const EXPLORE_SHIFT_X_DESKTOP = 0;
export const EXPLORE_SHIFT_Y_PORTRAIT = 0;

export const CAMERA_EASE = 2.6;
export const MIN_ZOOM_DISTANCE = 1.38;
export const MAX_ZOOM_DISTANCE = 5.6;
export const ENTITY_CAMERA_CLEARANCE = 0.22;

export const EARTH_SPIN = 0.05;
export const SATELLITE_SPEED = 0.35;

export const PORTRAIT_BREAKPOINT = 768;
export const LANDSCAPE_PHONE_MAX_HEIGHT = 520;

export function viewportKind(width: number, height: number): ViewportKind {
  if (width > height && height <= LANDSCAPE_PHONE_MAX_HEIGHT) {
    return "mobile-landscape";
  }
  if (width < PORTRAIT_BREAKPOINT || width < height) {
    return "mobile-portrait";
  }
  return "desktop";
}

// Decorative demo values: not live measurements or real positioning.
export const DEMO_LAT = "34.0522° N";
export const DEMO_LNG = "118.2437° W";
export const DEMO_SCAN_PERCENT = 87.3;

export function fitDistance(fill: number, aspect: number): number {
  const halfFov = ((CAMERA_FOV / 2) * Math.PI) / 180;
  return EARTH_RADIUS / (fill * Math.tan(halfFov) * Math.min(1, aspect));
}

export function effectiveMaxZoomDistance(fitDist: number): number {
  return Math.max(MAX_ZOOM_DISTANCE, fitDist);
}

export function safeMinZoomDistance(
  entityRadius: number | null,
  baseMinZoom: number = MIN_ZOOM_DISTANCE,
): number {
  if (entityRadius === null || !Number.isFinite(entityRadius) || entityRadius <= 0) {
    return baseMinZoom;
  }
  return Math.max(baseMinZoom, entityRadius + ENTITY_CAMERA_CLEARANCE);
}

export function clampFocusDistance(
  requestedDistance: number,
  entityRadius: number | null,
  maxZoom: number,
  baseMinZoom: number = MIN_ZOOM_DISTANCE,
): number {
  const minSafe = safeMinZoomDistance(entityRadius, baseMinZoom);
  const safeRequested = Number.isFinite(requestedDistance) ? requestedDistance : minSafe;
  return Math.min(maxZoom, Math.max(minSafe, safeRequested));
}

// Calms stacked additive bloom on short landscape phones where dense city lights saturate.
export function surfaceToneForViewport(kind: ViewportKind): number {
  return kind === "mobile-landscape" ? 0.5 : 1;
}

// Holographic Earth. `detail` eases 0 (landing) -> 1 (exploring).
export const DETAIL_EASE = 1.8;
export const HOLO_CYAN = "#00c8ff";
export const HOLO_BLUE = "#168bff";
export const LAND_DOT_SIZE = 0.0018;
export const OCEAN_DOT_SIZE = 0.0045;
// Share of land dots shown on landing.
export const LANDING_DOT_SHARE = 0.62;
export const SCAN_SPEED = 0.35;
// Faces Africa/Europe toward the camera.
export const EARTH_START_YAW = -0.35;
export const EARTH_TILT = 0.36;
export const HOLOGRAPHIC_SATELLITE_COUNT = 3;
export const SATELLITE_LOCAL_SCALE = 0.024;
