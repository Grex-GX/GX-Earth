import { useEffect, useMemo } from "react";
import type { ReactElement } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry } from "three";

import { samplePoints } from "@/lib/land-sampling";
import type { LandMask } from "@/lib/land-sampling";
import { pointsFragment, pointsVertex } from "./shaders";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

export function DotLayer({
  mask,
  total,
  land,
  size,
  share,
  intensity,
  color,
  hot,
  shared,
}: {
  mask: LandMask;
  total: number;
  land: boolean;
  size: number;
  share: number;
  intensity: number;
  color: string;
  hot: string;
  shared: SharedUniforms;
}): ReactElement {
  const geometry = useMemo(() => {
    const pts = samplePoints(mask, total, land);
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pts.positions, 3));
    g.setAttribute("aRand", new BufferAttribute(pts.random, 1));
    g.setAttribute("aCoast", new BufferAttribute(pts.coast, 1));
    return g;
  }, [mask, total, land]);

  const uniforms = useMemo(
    () => ({
      ...shared,
      uSize: { value: size },
      uShare: { value: share },
      uIntensity: { value: intensity },
      uColor: colorUniform(color),
      uHot: colorUniform(hot),
    }),
    [shared, size, share, intensity, color, hot],
  );

  useEffect(
    () => () => {
      geometry.dispose();
    },
    [geometry],
  );

  return (
    <points geometry={geometry} renderOrder={2.5} frustumCulled={false}>
      <shaderMaterial
        vertexShader={pointsVertex}
        fragmentShader={pointsFragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
      />
    </points>
  );
}
