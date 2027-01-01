import { useEffect, useMemo, useState } from "react";
import type { ReactElement } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry } from "three";

import { HOLO_CYAN } from "@/lib/earth-config";

// Borders share the coastline cyan family, slightly deeper.
const HOLO_BORDER = "#22D2FF";
const DESKTOP_BOUNDARIES_URL = "/earth/earth-boundaries-desktop.bin";
const MOBILE_BOUNDARIES_URL = "/earth/earth-boundaries-mobile.bin";
import { decodeGeographicLines } from "@/lib/geographic-lines";
import type { GeographicLines } from "@/lib/geographic-lines";
import { geographicLineFragment, geographicLineVertex } from "./shaders";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

function Contour({
  positions,
  border,
  shared,
  glow = 1,
  scale = 1,
}: {
  positions: Float32Array;
  border: boolean;
  glow?: number;
  scale?: number;
  shared: SharedUniforms;
}): ReactElement {
  const geometry = useMemo(() => {
    const result = new BufferGeometry();
    result.setAttribute("position", new BufferAttribute(positions, 3));
    return result;
  }, [positions]);
  const uniforms = useMemo(
    () => ({
      uBorderColor: colorUniform(border ? HOLO_BORDER : HOLO_CYAN),
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uBorderOpacity: shared.uBorderOpacity,
      uSceneBrightness: shared.uSceneBrightness,
      uEarthOceanOpacity: shared.uEarthOceanOpacity,
      uEarthContinentOpacity: shared.uEarthContinentOpacity,
      uBorder: { value: border ? 1 : 0 },
      uGlow: { value: glow },
    }),
    [border, shared, glow],
  );
  useEffect(
    () => () => {
      geometry.dispose();
    },
    [geometry],
  );
  return (
    <lineSegments geometry={geometry} renderOrder={4} frustumCulled={false} scale={scale}>
      <shaderMaterial
        vertexShader={geographicLineVertex}
        fragmentShader={geographicLineFragment}
        uniforms={uniforms}
        blending={AdditiveBlending}
        transparent
        depthWrite={false}
      />
    </lineSegments>
  );
}

// Separate native 1:10m coastline and land-boundary datasets, never inferred from texture pixels.
export function GeographicContours({
  compact,
  shared,
  bordersVisible = true,
  onLoaded,
}: {
  compact: boolean;
  shared: SharedUniforms;
  bordersVisible?: boolean;
  onLoaded: () => void;
}): ReactElement | null {
  const [lines, setLines] = useState<GeographicLines | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function load(): Promise<void> {
      try {
        const response = await fetch(compact ? MOBILE_BOUNDARIES_URL : DESKTOP_BOUNDARIES_URL, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error("Geographic data unavailable");
        }
        const decoded = decodeGeographicLines(await response.arrayBuffer(), compact);
        if (!controller.signal.aborted) {
          setLines(decoded);
          onLoaded();
        }
      } catch {
        // Retain the existing atlas geography if a boundary download is unavailable.
        if (!controller.signal.aborted) {
          onLoaded();
        }
      }
    }
    void load();
    return () => {
      controller.abort();
    };
  }, [compact, onLoaded]);
  if (lines === null) {
    return null;
  }
  return (
    <group>
      <Contour positions={lines.coasts} border={false} shared={shared} />
      {compact ? null : (
        <Contour
          positions={lines.coasts}
          border={false}
          shared={shared}
          glow={0.22}
          scale={1.0015}
        />
      )}
      <group visible={bordersVisible}>
        <Contour positions={lines.borders} border shared={shared} />
        {compact ? null : (
          <Contour positions={lines.borders} border shared={shared} glow={0.11} scale={1.0015} />
        )}
      </group>
    </group>
  );
}
