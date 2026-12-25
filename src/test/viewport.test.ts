import { Group, Mesh, ShaderMaterial } from "three";
import { describe, expect, it } from "vitest";

import { createSharedUniforms, syncSharedUniforms } from "@/components/earth/holo/uniforms";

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
});
