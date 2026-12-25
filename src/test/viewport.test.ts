import { describe, expect, it } from "vitest";

import {
  EXPLORE_FILL_PORTRAIT,
  effectiveMaxZoomDistance,
  fitDistance,
  surfaceToneForViewport,
  viewportKind,
} from "@/lib/earth-config";

describe("viewportKind responsive classification", () => {
  it("classifies standard desktop viewports", () => {
    expect(viewportKind(1440, 900)).toBe("desktop");
    expect(viewportKind(1024, 768)).toBe("desktop");
    expect(viewportKind(768, 600)).toBe("desktop");
  });

  it("classifies mobile portrait viewports", () => {
    expect(viewportKind(390, 844)).toBe("mobile-portrait");
    expect(viewportKind(375, 667)).toBe("mobile-portrait");
  });

  it("classifies mobile landscape viewports without affecting desktop", () => {
    expect(viewportKind(844, 390)).toBe("mobile-landscape");
    expect(viewportKind(667, 375)).toBe("mobile-landscape");
    expect(viewportKind(932, 430)).toBe("mobile-landscape");
  });

  it("allows OrbitControls zoom distance to reach the portrait framing distance", () => {
    const portrait390 = fitDistance(EXPLORE_FILL_PORTRAIT, 390 / 844);
    const portrait360 = fitDistance(EXPLORE_FILL_PORTRAIT, 360 / 780);
    expect(effectiveMaxZoomDistance(portrait390)).toBeGreaterThanOrEqual(portrait390);
    expect(effectiveMaxZoomDistance(portrait360)).toBeGreaterThanOrEqual(portrait360);
    expect(effectiveMaxZoomDistance(3)).toBeGreaterThanOrEqual(5.6);
  });

  it("balances additive lighting only on mobile landscape", () => {
    expect(surfaceToneForViewport("desktop")).toBe(1);
    expect(surfaceToneForViewport("mobile-portrait")).toBe(1);
    expect(surfaceToneForViewport("mobile-landscape")).toBeLessThan(0.7);
    expect(surfaceToneForViewport("mobile-landscape")).toBeGreaterThanOrEqual(0.45);
  });
});
