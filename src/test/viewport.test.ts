import { Group, Mesh, ShaderMaterial } from "three";
import { describe, expect, it } from "vitest";

import { createSharedUniforms, syncSharedUniforms } from "@/components/earth/holo/uniforms";

import {
  CAMERA_NEAR,
  ENTITY_CAMERA_CLEARANCE,
  EXPLORE_FILL_PORTRAIT,
  MIN_ZOOM_DISTANCE,
  clampFocusDistance,
  effectiveMaxZoomDistance,
  fitDistance,
  safeMinZoomDistance,
  surfaceToneForViewport,
  viewportKind,
} from "@/lib/earth-config";
import { satelliteShellRadius } from "@/lib/satellites/orbital-math";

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

  it("syncs shared uniforms onto ShaderMaterials whose uniform objects were shallow-cloned", () => {
    const shared = createSharedUniforms();
    shared.uScale.value = 1019;
    shared.uTone.value = 1;
    shared.uDetail.value = 0;
    shared.uTime.value = 1.25;
    shared.uScanY.value = -0.4;

    const clonedMaterial = new ShaderMaterial({
      uniforms: {
        uScale: { value: shared.uScale.value },
        uTone: { value: shared.uTone.value },
        uDetail: { value: shared.uDetail.value },
        uTime: { value: shared.uTime.value },
        uScanY: { value: shared.uScanY.value },
        uCustom: { value: 42 },
      },
    });
    const group = new Group();
    group.add(new Mesh(undefined, clonedMaterial));

    // Rotate portrait -> landscape.
    shared.uScale.value = 471;
    shared.uTone.value = 0.5;
    shared.uDetail.value = 0.85;
    shared.uTime.value = 3.5;
    shared.uScanY.value = 0.7;
    syncSharedUniforms(group, shared);

    expect(clonedMaterial.uniforms["uScale"]?.value).toBe(471);
    expect(clonedMaterial.uniforms["uTone"]?.value).toBe(0.5);
    expect(clonedMaterial.uniforms["uDetail"]?.value).toBe(0.85);
    expect(clonedMaterial.uniforms["uTime"]?.value).toBe(3.5);
    expect(clonedMaterial.uniforms["uScanY"]?.value).toBe(0.7);
    expect(clonedMaterial.uniforms["uCustom"]?.value).toBe(42);

    // Rotate landscape -> portrait.
    shared.uScale.value = 1019;
    shared.uTone.value = 1;
    syncSharedUniforms(group, shared);

    expect(clonedMaterial.uniforms["uScale"]?.value).toBe(1019);
    expect(clonedMaterial.uniforms["uTone"]?.value).toBe(1);
    expect(clonedMaterial.uniforms["uCustom"]?.value).toBe(42);
  });

  it("enforces safe camera near-plane and dynamic Focus/Follow clearance for LEO, MEO, GEO, and aircraft", () => {
    expect(CAMERA_NEAR).toBe(0.02);
    expect(CAMERA_NEAR).toBeLessThan(0.05);
    expect(CAMERA_NEAR).toBeLessThan(ENTITY_CAMERA_CLEARANCE);

    expect(safeMinZoomDistance(null)).toBe(MIN_ZOOM_DISTANCE);
    expect(safeMinZoomDistance(1.018)).toBe(MIN_ZOOM_DISTANCE);
    expect(safeMinZoomDistance(1.096)).toBe(MIN_ZOOM_DISTANCE);
    expect(safeMinZoomDistance(1.293)).toBeCloseTo(1.513, 4);
    expect(safeMinZoomDistance(1.326)).toBeCloseTo(1.546, 4);

    // Focus/Follow distance must always stay >= safeMinZoomDistance and <= maxZoom.
    expect(clampFocusDistance(1.38, 1.326, 5.6)).toBeCloseTo(1.546, 4);
    expect(clampFocusDistance(1.38, 1.293, 5.6)).toBeCloseTo(1.513, 4);
    expect(clampFocusDistance(1.62, 1.018, 5.6)).toBeCloseTo(1.62, 4);
    expect(clampFocusDistance(1.2, 1.096, 5.6)).toBeCloseTo(MIN_ZOOM_DISTANCE, 4);
    expect(clampFocusDistance(9.0, 1.326, 5.6)).toBe(5.6);
    expect(clampFocusDistance(Number.NaN, 1.326, 5.6)).toBeCloseTo(1.546, 4);

    // Expanded v0.9.12 orbital shells keep safe clearance >= 0.22 >> CAMERA_NEAR.
    const geoR = satelliteShellRadius(35_786);
    const meoR = satelliteShellRadius(20_200);
    const leoR = satelliteShellRadius(420);
    expect(safeMinZoomDistance(geoR) - geoR).toBeGreaterThanOrEqual(ENTITY_CAMERA_CLEARANCE - 1e-6);
    expect(safeMinZoomDistance(meoR) - meoR).toBeGreaterThanOrEqual(ENTITY_CAMERA_CLEARANCE - 1e-6);
    expect(safeMinZoomDistance(leoR) - leoR).toBeGreaterThanOrEqual(ENTITY_CAMERA_CLEARANCE - 1e-6);
    expect(clampFocusDistance(1.5, geoR, 5.6) - geoR).toBeGreaterThanOrEqual(ENTITY_CAMERA_CLEARANCE - 1e-6);
  });
});
