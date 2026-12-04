import { useMemo } from "react";
import { AdditiveBlending, FrontSide } from "three";

import { HOLO_CYAN } from "@/lib/earth-config";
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

const rimFragment = `
  uniform vec3 uColor;
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float d = dot(normalize(vNormal), normalize(vView));
    float i = pow(1.0 - clamp(d, 0.0, 1.0), 7.0);
    float breath = 0.97 + 0.03 * sin(uTime * 0.35);
    gl_FragColor = vec4(mix(uColor, vec3(0.8, 0.97, 1.0), i * 0.4) * breath * 2.1, i);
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
  const rimUniforms = useMemo(
    () => ({ uColor: colorUniform(HOLO_CYAN), uTime: shared.uTime }),
    [shared],
  );
  return (
    <group>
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
