import { useEffect, useMemo, useState } from "react";
import type { ReactElement } from "react";
import { BackSide, FrontSide, TextureLoader } from "three";
import type { Texture } from "three";

import { HOLO_BLUE, HOLO_CYAN } from "@/lib/earth-config";
import { geographicFragment, geographicVertex } from "./shaders";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

const EARTH_GEOGRAPHY_URL = "/earth/earth-geography.png";

// Two explicit passes avoid ambiguous double-sided transparent sorting.
// Rear geometry is drawn first; neither pass occludes the far hemisphere.
export function GeographicSurface({
  shared,
  segments,
  showRearSurface = true,
  onLoaded,
}: {
  shared: SharedUniforms;
  segments: number;
  showRearSurface?: boolean | undefined;
  onLoaded: () => void;
}): ReactElement | null {
  const [atlas, setAtlas] = useState<Texture | null>(null);
  useEffect(() => {
    let cancelled = false;
    const texture = new TextureLoader().load(EARTH_GEOGRAPHY_URL, (loaded) => {
      if (cancelled) {
        loaded.dispose();
        return;
      }
      loaded.premultiplyAlpha = false;
      setAtlas(loaded);
      onLoaded();
    });
    return () => {
      cancelled = true;
      texture.dispose();
    };
  }, [onLoaded]);

  const uniforms = useMemo(
    () => ({
      ...shared,
      uAtlas: { value: atlas },
      uBorderColor: colorUniform(HOLO_CYAN),
      uBlue: colorUniform(HOLO_BLUE),
    }),
    [atlas, shared],
  );
  if (atlas === null) {
    return null;
  }
  return (
    <group>
      <mesh renderOrder={1} visible={showRearSurface}>
        <sphereGeometry args={[1, segments, segments]} />
        <shaderMaterial
          vertexShader={geographicVertex}
          fragmentShader={geographicFragment}
          uniforms={uniforms}
          side={BackSide}
          transparent
          depthWrite={false}
        />
      </mesh>
      <mesh renderOrder={3}>
        <sphereGeometry args={[1.001, segments, segments]} />
        <shaderMaterial
          vertexShader={geographicVertex}
          fragmentShader={geographicFragment}
          uniforms={uniforms}
          side={FrontSide}
          transparent
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
