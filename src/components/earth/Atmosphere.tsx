import { useMemo } from "react";
import { AdditiveBlending, BackSide, FrontSide } from "three";

import { HOLO_BLUE, HOLO_CYAN } from "@/lib/earth-config";
import { colorUniform } from "./holo/uniforms";
import type { SharedUniforms } from "./holo/uniforms";
import type { ReactElement } from "react";

const vertexShader = `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const haloFragment = `
  uniform vec3 uColor;
  uniform float uStrength;
  uniform float uTime;
  uniform float uTone;
  uniform float uAtmosphereGlow;
  uniform float uSceneBrightness;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float d = -dot(normalize(vNormal), normalize(vView));
    float i = 1.0 - smoothstep(0.0, 0.42, d);
    gl_FragColor = vec4(uColor * uSceneBrightness, pow(i, 2.4) * uStrength * (0.35 + 0.65 * uTone) * uAtmosphereGlow);
    #include <colorspace_fragment>
  }
`;

const rimFragment = `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uTone;
  uniform float uAtmosphereGlow;
  uniform float uSceneBrightness;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float d = dot(normalize(vNormal), normalize(vView));
    float i = pow(1.0 - clamp(d, 0.0, 1.0), 6.0);
    float breath = 0.97 + 0.03 * sin(uTime * 0.35);
    float tone = 0.55 + 0.45 * uTone;
    gl_FragColor = vec4(mix(uColor, vec3(0.8, 0.97, 1.0), i * 0.4) * breath * 2.1 * tone * uSceneBrightness * uAtmosphereGlow, clamp(i * tone * uAtmosphereGlow, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

export function Atmosphere({
  segments,
  shared,
  compact = false,
}: {
  segments: number;
  shared: SharedUniforms;
  compact?: boolean;
}): ReactElement {
  const haloUniforms = useMemo(
    () => ({
      uColor: colorUniform(HOLO_BLUE),
      uTime: shared.uTime,
      uTone: shared.uTone,
      uAtmosphereGlow: shared.uAtmosphereGlow,
      uSceneBrightness: shared.uSceneBrightness,
      uStrength: { value: compact ? 0.48 : 0.32 },
    }),
    [shared, compact],
  );
  const innerHaloUniforms = useMemo(
    () => ({
      uColor: colorUniform(HOLO_CYAN),
      uTime: shared.uTime,
      uTone: shared.uTone,
      uAtmosphereGlow: shared.uAtmosphereGlow,
      uSceneBrightness: shared.uSceneBrightness,
      uStrength: { value: 0.55 },
    }),
    [shared],
  );
  const rimUniforms = useMemo(
    () => ({
      uColor: colorUniform(HOLO_CYAN),
      uTime: shared.uTime,
      uTone: shared.uTone,
      uAtmosphereGlow: shared.uAtmosphereGlow,
      uSceneBrightness: shared.uSceneBrightness,
    }),
    [shared],
  );
  return (
    <group>
      {compact ? null : (
        <mesh renderOrder={6} scale={1.022}>
          <sphereGeometry args={[1, segments, segments]} />
          <shaderMaterial
            vertexShader={vertexShader}
            fragmentShader={haloFragment}
            uniforms={innerHaloUniforms}
            side={BackSide}
            blending={AdditiveBlending}
            transparent
            depthWrite={false}
          />
        </mesh>
      )}
      <mesh renderOrder={6} scale={compact ? 1.075 : 1.085}>
        <sphereGeometry args={[1, segments, segments]} />
        <shaderMaterial
          vertexShader={vertexShader}
          fragmentShader={haloFragment}
          uniforms={haloUniforms}
          side={BackSide}
          blending={AdditiveBlending}
          transparent
          depthWrite={false}
        />
      </mesh>
      <mesh renderOrder={6} scale={1.007}>
        <sphereGeometry args={[1, segments, segments]} />
        <shaderMaterial
          vertexShader={vertexShader}
          fragmentShader={rimFragment}
          uniforms={rimUniforms}
          side={FrontSide}
          blending={AdditiveBlending}
          transparent
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
