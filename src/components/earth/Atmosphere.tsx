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
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float d = -dot(normalize(vNormal), normalize(vView));
    float i = 1.0 - smoothstep(0.0, 0.38, d);
    gl_FragColor = vec4(uColor, i * i * 0.30);
    #include <colorspace_fragment>
  }
`;

const rimFragment = `
  uniform vec3 uColor;
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float d = dot(normalize(vNormal), normalize(vView));
    float i = pow(1.0 - clamp(d, 0.0, 1.0), 8.0);
    float breath = 0.97 + 0.03 * sin(uTime * 0.35);
    gl_FragColor = vec4(uColor * breath * 1.65, i * 0.95);
    #include <colorspace_fragment>
  }
`;

export function Atmosphere({
  segments,
  shared,
}: {
  segments: number;
  shared: SharedUniforms;
}): ReactElement {
  const haloUniforms = useMemo(
    () => ({ uColor: colorUniform(HOLO_BLUE), uTime: shared.uTime }),
    [shared],
  );
  const rimUniforms = useMemo(
    () => ({ uColor: colorUniform(HOLO_CYAN), uTime: shared.uTime }),
    [shared],
  );
  return (
    <group>
      <mesh renderOrder={6} scale={1.035}>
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
      <mesh renderOrder={6} scale={1.006}>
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
