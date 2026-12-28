import { useEffect, useMemo } from "react";
import type { ReactElement } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry } from "three";

import type { CityLightData } from "@/lib/city-lights";
import { HOLO_CYAN } from "@/lib/earth-config";
import { createMetropolitanFields } from "@/lib/metropolitan-fields";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

const vertexShader = `
  uniform float uScale;
  uniform float uMaxPointSize;
  attribute float aStrength;
  attribute float aSize;
  varying float vStrength;
  varying float vFacing;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float facing = dot(normalize(normalMatrix * position), normalize(-mv.xyz));
    vFacing = smoothstep(-0.04, 0.3, facing);
    vStrength = aStrength;
    gl_PointSize = clamp(aSize * uScale / -mv.z, 1.0, uMaxPointSize);
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = `
  uniform vec3 uCityColor;
  uniform float uDetail;
  uniform float uTone;
  uniform float uCityIntensity;
  uniform float uCityOpacity;
  uniform float uSceneBrightness;
  varying float vStrength;
  varying float vFacing;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float edge = 1.0 - smoothstep(0.65, 1.0, d);
    float field = exp(-d * d * 6.0);
    float halo = exp(-d * d * 3.5) * 0.16;
    float op = clamp(uCityOpacity, 0.0, 2.0);
    float intensity = clamp(uCityIntensity, 0.0, 2.0) / (1.0 + 0.18 * max(0.0, uCityIntensity - 1.0));
    float sceneGain = clamp(uSceneBrightness, 0.0, 2.0) * 1.45 / (1.0 + 0.22 * max(0.0, uSceneBrightness - 1.0));
    vec3 outerTint = mix(uCityColor, vec3(0.56, 0.92, 1.0), 0.35);
    vec3 core = mix(uCityColor, vec3(0.84, 0.98, 1.0), 0.22);
    vec3 color = mix(outerTint, mix(uCityColor, core, field), sqrt(field));
    float alpha = (field + halo) * edge * vStrength * 0.72 * op;
    alpha *= mix(0.025, 1.0, vFacing) * mix(0.55, 1.0, uDetail) * uTone * uTone;
    gl_FragColor = vec4(color * intensity * sceneGain, clamp(alpha, 0.0, 1.0));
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
      uMaxPointSize: { value: compact ? 40.0 : 80.0 },
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uCityIntensity: shared.uCityIntensity,
      uCityOpacity: shared.uCityOpacity,
      uSceneBrightness: shared.uSceneBrightness,
      uCityColor: colorUniform(HOLO_CYAN),
    }),
    [shared, compact],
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
