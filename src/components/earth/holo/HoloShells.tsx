import { useEffect, useMemo } from "react";
import type { ReactElement } from "react";
import { AdditiveBlending, IcosahedronGeometry, WireframeGeometry } from "three";

import { HOLO_BLUE, HOLO_CYAN } from "@/lib/earth-config";
import { gridFragment, lineVertex, shellFragment, shellVertex } from "./shaders";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

// Extra transparent layers: an inner scanning shell and a fine geodesic mesh (exploration).
export function HoloShells({
  shared,
  segments,
  geodesic,
}: {
  shared: SharedUniforms;
  segments: number;
  geodesic: boolean;
}): ReactElement {
  const shellUniforms = useMemo(
    () => ({
      uTime: shared.uTime,
      uDetail: shared.uDetail,
      uScanY: shared.uScanY,
      uColor: colorUniform(HOLO_CYAN),
    }),
    [shared],
  );
  const meshUniforms = useMemo(
    () => ({
      uDetail: shared.uDetail,
      uBase: { value: 0.015 },
      uGain: { value: 0.07 },
      uColor: colorUniform(HOLO_BLUE),
    }),
    [shared],
  );
  const wire = useMemo(() => {
    if (!geodesic) {
      return null;
    }
    const source = new IcosahedronGeometry(1.045, 3);
    const geometry = new WireframeGeometry(source);
    source.dispose();
    return geometry;
  }, [geodesic]);
  useEffect(
    () => () => {
      wire?.dispose();
    },
    [wire],
  );

  return (
    <group>
      <mesh scale={0.975} renderOrder={2}>
        <sphereGeometry args={[1, segments, segments]} />
        <shaderMaterial
          vertexShader={shellVertex}
          fragmentShader={shellFragment}
          uniforms={shellUniforms}
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </mesh>
      {wire === null ? null : (
        <lineSegments geometry={wire} renderOrder={2.2}>
          <shaderMaterial
            vertexShader={lineVertex}
            fragmentShader={gridFragment}
            uniforms={meshUniforms}
            transparent
            depthWrite={false}
            blending={AdditiveBlending}
          />
        </lineSegments>
      )}
    </group>
  );
}
