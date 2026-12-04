import { useEffect, useMemo, useState } from "react";
import type { ReactElement } from "react";
import { AdditiveBlending, BackSide, FrontSide, TextureLoader } from "three";
import type { Texture } from "three";

import geography from "@/assets/earth-geography.png.asset.json";
import { HOLO_BLUE, HOLO_CYAN } from "@/lib/earth-config";
import { geographicFragment, geographicVertex } from "./shaders";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

// Two explicit passes avoid ambiguous double-sided transparent sorting.
// Rear geometry is drawn first; neither pass occludes the far hemisphere.
export function GeographicSurface({
  shared,
  segments,
  onLoaded,
}: {
  shared: SharedUniforms;
  segments: number;
  onLoaded: () => void;
}): ReactElement | null {
  const [atlas, setAtlas] = useState<Texture | null>(null);
  useEffect(() => {
    let cancelled = false;
    const texture = new TextureLoader().load(geography.url, (loaded) => {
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
      uCyan: colorUniform(HOLO_CYAN),
      uBlue: colorUniform(HOLO_BLUE),
    }),
    [atlas, shared],
  );
  if (atlas === null) {
    return null;
  }
  return (
    <group>
      <mesh renderOrder={1}>
        <sphereGeometry args={[1, segments, segments]} />
        <shaderMaterial
          vertexShader={geographicVertex}
          fragmentShader={geographicFragment}
          uniforms={uniforms}
          side={BackSide}
          blending={AdditiveBlending}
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
          blending={AdditiveBlending}
          transparent
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
