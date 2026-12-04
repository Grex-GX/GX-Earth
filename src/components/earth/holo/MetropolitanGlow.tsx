import { useEffect, useMemo } from "react";
import type { ReactElement } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry } from "three";

import type { CityLightData } from "@/lib/city-lights";
import { CITY_CORE, CITY_CYAN, CITY_HALO } from "@/lib/earth-config";
import { createMetropolitanFields } from "@/lib/metropolitan-fields";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

const vertexShader = `
  uniform float uScale;
  attribute float aStrength;
  attribute float aSize;
  varying float vStrength;
  varying float vFacing;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float facing = dot(normalize(normalMatrix * position), normalize(-mv.xyz));
    vFacing = smoothstep(-0.04, 0.3, facing);
    vStrength = aStrength;
    gl_PointSize = clamp(aSize * uScale / -mv.z, 1.0, 80.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = `
  uniform vec3 uColor;
  uniform vec3 uBlue;
  uniform vec3 uCore;
  uniform float uDetail;
  varying float vStrength;
  varying float vFacing;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float edge = 1.0 - smoothstep(0.65, 1.0, d);
    float field = exp(-d * d * 6.0);
    float halo = exp(-d * d * 3.5) * 0.16;
    vec3 core = mix(uColor, uCore, 0.42);
    vec3 color = mix(uBlue, mix(uColor, core, field), sqrt(field));
    float alpha = (field + halo) * edge * vStrength * 0.48;
    alpha *= mix(0.025, 1.0, vFacing) * mix(0.55, 1.0, uDetail);
    gl_FragColor = vec4(color, alpha);
  }
`;

// One extra draw call includes the cyan field and its secondary blue falloff.
export function MetropolitanGlow({
  cities,
  compact,
  shared,
}: {
  cities: CityLightData;
  compact: boolean;
  shared: SharedUniforms;
}): ReactElement {
  const geometry = useMemo(() => {
    const fields = createMetropolitanFields(cities, compact);
    const result = new BufferGeometry();
    result.setAttribute("position", new BufferAttribute(fields.positions, 3));
    result.setAttribute("aStrength", new BufferAttribute(fields.strengths, 1));
    result.setAttribute("aSize", new BufferAttribute(fields.sizes, 1));
    return result;
  }, [cities, compact]);
  const uniforms = useMemo(
    () => ({
      uScale: shared.uScale,
      uDetail: shared.uDetail,
      uColor: colorUniform(CITY_CYAN),
      uCore: colorUniform(CITY_CORE),
      uBlue: colorUniform(CITY_HALO),
    }),
    [shared],
  );
  useEffect(
    () => () => {
      geometry.dispose();
    },
    [geometry],
  );
  return (
    <points geometry={geometry} renderOrder={4.5} frustumCulled={false}>
      <shaderMaterial
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
      />
    </points>
  );
}
