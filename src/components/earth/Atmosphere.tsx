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
  uniform vec3 uAtmosphereColor;
  uniform float uStrength;
  uniform float uTime;
  uniform float uTone;
  uniform float uAtmosphereGlow;
  uniform float uSceneBrightness;
  uniform float uOuterTint;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float d = -dot(normalize(vNormal), normalize(vView));
    float i = 1.0 - smoothstep(0.0, 0.42, d);
    float glow = clamp(uAtmosphereGlow, 0.0, 2.0) / (1.0 + 0.22 * max(0.0, uAtmosphereGlow - 1.0));
    float sceneGain = clamp(uSceneBrightness, 0.0, 2.0) * 1.45 / (1.0 + 0.22 * max(0.0, uSceneBrightness - 1.0));
    vec3 col = mix(uAtmosphereColor, uAtmosphereColor * vec3(0.45, 0.68, 1.0), uOuterTint);
    gl_FragColor = vec4(col * sceneGain, clamp(pow(i, 2.4) * uStrength * (0.35 + 0.65 * uTone) * glow, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

const rimFragment = `
  uniform vec3 uAtmosphereColor;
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
    float glow = clamp(uAtmosphereGlow, 0.0, 2.0) / (1.0 + 0.22 * max(0.0, uAtmosphereGlow - 1.0));
    float sceneGain = clamp(uSceneBrightness, 0.0, 2.0) * 1.45 / (1.0 + 0.22 * max(0.0, uSceneBrightness - 1.0));
    vec3 rimCol = mix(uAtmosphereColor, vec3(0.86, 0.98, 1.0), i * 0.4);
    gl_FragColor = vec4(rimCol * breath * 2.1 * tone * sceneGain * glow, clamp(i * tone * glow, 0.0, 1.0));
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
      uAtmosphereColor: colorUniform(HOLO_BLUE),
      uOuterTint: { value: 0.7 },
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
      uAtmosphereColor: colorUniform(HOLO_CYAN),
      uOuterTint: { value: 0.0 },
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
      uAtmosphereColor: colorUniform(HOLO_CYAN),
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
        <mesh renderOrder={5.2} scale={1.022}>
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
      <mesh renderOrder={5.2} scale={compact ? 1.075 : 1.085}>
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
      <mesh renderOrder={5.2} scale={1.007}>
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
